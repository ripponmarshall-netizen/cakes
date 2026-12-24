-- Partner Ledger v5: the same draw can't be recorded twice, even when two
-- bankers were both offline when they paid it. The first to sync is saved;
-- the second is refused with a message saying what is already there.
-- Run after 20261022000000_ledger_v4.sql. Safe to re-run. Changes no records.

-- ─── How many draws a member has in one month of the cycle. Nearly always 1,
-- but someone with several hands can have two in a month. Same rules as
-- buildSchedule in src/lib/calc.ts: change them together.
create or replace function public.member_draws_in_month(p_member uuid, p_period integer)
returns integer language plpgsql stable set search_path = '' as $$
declare
  p public.partners%rowtype;
  seat jsonb;                 -- member id -> who sits in their seat now
  rem jsonb;                  -- active member id -> half hands not placed yet
  a text[] := '{}';           -- draw slots: first member,
  b text[] := '{}';           -- second member (two half hands sharing),
  half boolean[] := '{}';     -- and whether it is a half-hand slot
  ids text[];
  e text;
  x text;
  parts integer;
  r integer;
  i integer;
  lone integer;
  total integer := 0;
  run integer := 0;
  months integer[];
  n integer := 0;
begin
  select q.* into p from public.partners q
  join public.members m on m.partner_id = q.id where m.id = p_member;
  if not found then
    return 0;
  end if;

  with recursive walk(id, cur) as (
    select m.id, m.id from public.members m where m.partner_id = p.id
    union
    select w.id, m.replaced_by from walk w join public.members m on m.id = w.cur
    where m.replaced_by is not null
  )
  select jsonb_object_agg(w.id, w.cur) into seat
  from walk w join public.members m on m.id = w.cur where m.replaced_by is null;

  select jsonb_object_agg(m.id, (m.hands * 2)::integer) into rem
  from public.members m where m.partner_id = p.id and m.replaced_by is null;

  -- The saved draw order, minus anything that no longer fits.
  foreach e in array p.draw_order loop
    ids := '{}';
    parts := 0;
    foreach x in array string_to_array(e, '|') loop
      continue when x = '';
      parts := parts + 1;
      exit when parts > 2;
      x := coalesce(seat ->> x, x);
      if rem ->> x is not null and x <> all (ids) then
        ids := ids || x;
      end if;
    end loop;
    continue when cardinality(ids) = 0;

    if cardinality(ids) = 1 then
      r := (rem ->> ids[1])::integer;
      if r >= 2 and (strpos(e, '|') = 0 or r % 2 = 0) then
        a := a || ids[1]; b := b || null::text; half := half || false;
        rem := rem || jsonb_build_object(ids[1], r - 2);
      elsif r % 2 = 1 then
        a := a || ids[1]; b := b || null::text; half := half || true;
        rem := rem || jsonb_build_object(ids[1], r - 1);
      end if;
    else
      foreach x in array ids loop
        r := (rem ->> x)::integer;
        if r % 2 = 1 then
          rem := rem || jsonb_build_object(x, r - 1);
        else
          ids := array_remove(ids, x);
        end if;
      end loop;
      if cardinality(ids) > 0 then
        a := a || ids[1]; b := b || ids[2]; half := half || true;
      end if;
    end if;
  end loop;

  -- Two half hands left on their own share one draw.
  lone := null;
  for i in 1 .. cardinality(a) loop
    if half[i] and b[i] is null then
      if lone is null then
        lone := i;
      else
        b[lone] := a[i];
        a[i] := null;
        lone := null;
      end if;
    end if;
  end loop;

  -- Hands not in the saved order go last, in the order the seats were taken.
  for x, r in
    with recursive back(id, src, at) as (
      select m.id, m.id, m.created_at from public.members m
      where m.partner_id = p.id and m.replaced_by is null
      union
      select k.id, m.id, m.created_at from back k join public.members m on m.replaced_by = k.src
    )
    select m.id::text, (rem ->> m.id::text)::integer
    from public.members m join back k on k.id = m.id
    group by m.id, m.created_at
    order by min(k.at), m.created_at, m.id
  loop
    while r >= 2 loop
      a := a || x; b := b || null::text; half := half || false;
      r := r - 2;
    end loop;
    if r = 1 then
      lone := null;
      for i in 1 .. cardinality(a) loop
        if half[i] and a[i] <> x and b[i] is null then
          lone := i;
          exit;
        end if;
      end loop;
      if lone is null then
        a := a || x; b := b || null::text; half := half || true;
      else
        b[lone] := x;
      end if;
    end if;
  end loop;

  -- Spread the draws over the months that have one.
  months := array(
    select g from generate_series(1, p.term_months) g where g <> all (p.no_draw_months) order by g
  );
  for i in 1 .. cardinality(a) loop
    continue when a[i] is null;
    total := total + case when half[i] and b[i] is null then 1 else 2 end;
  end loop;
  for i in 1 .. cardinality(a) loop
    continue when a[i] is null;
    run := run + case when half[i] and b[i] is null then 1 else 2 end;
    if months[(run * cardinality(months) + total - 1) / total] = p_period then
      n := n + (a[i] = p_member::text)::integer + coalesce((b[i] = p_member::text)::integer, 0);
    end if;
  end loop;
  return n;
end;
$$;

revoke execute on function public.member_draws_in_month(uuid, integer) from public, anon;
grant execute on function public.member_draws_in_month(uuid, integer) to authenticated;

-- ─── Refuse a draw that is already recorded.
create or replace function public.guard_double_draw()
returns trigger language plpgsql set search_path = '' as $$
declare
  who public.members%rowtype;
  nxt public.members%rowtype;
  line uuid[];
  prev public.payouts%rowtype;
  drawn integer;
  this_month integer;
  owed integer;
begin
  if new.kind <> 'draw' or new.voided_at is not null then
    return new;
  end if;

  -- One draw at a time per partner, so two phones syncing in the same instant
  -- can't both get past the check below.
  perform pg_advisory_xact_lock(hashtextextended('draw:' || new.partner_id::text, 0));

  -- The same phone sending the same draw again: already saved, not a second one.
  if exists (select 1 from public.payouts where id = new.id) then
    return new;
  end if;

  -- Whoever holds the hand now, plus everyone it was bought from.
  select * into who from public.members where id = new.member_id;
  if not found then
    return new;
  end if;
  while who.replaced_by is not null and who.transfer_mode = 'buyout' loop
    select * into nxt from public.members where id = who.replaced_by;
    exit when not found;
    who := nxt;
  end loop;
  with recursive chain(id) as (
    select who.id
    union
    select m.id from public.members m join chain c on m.replaced_by = c.id where m.transfer_mode = 'buyout'
  )
  select array_agg(id) into line from chain;

  select count(*), count(*) filter (where period = new.period) into drawn, this_month
  from public.payouts
  where partner_id = new.partner_id and member_id = any (line) and kind = 'draw' and voided_at is null;

  owed := ceil(who.hands);  -- one draw a hand; a half hand has its own (smaller) one
  if drawn < owed
     and (this_month = 0 or this_month < public.member_draws_in_month(who.id, new.period)) then
    return new;
  end if;

  select * into prev from public.payouts
  where partner_id = new.partner_id and member_id = any (line) and kind = 'draw' and voided_at is null
  order by (period = new.period) desc, created_at desc
  limit 1;
  -- Short: the app shows it for about five seconds.
  raise exception '%''s month % draw is already recorded (J$% on %). Check cash didn''t go out twice.',
    who.name, prev.period, replace(to_char(prev.net, 'FM999,999,999,990.00'), '.00', ''), to_char(prev.paid_on, 'FMDD Mon');
end;
$$;

create or replace trigger payouts_no_double before insert on public.payouts
  for each row execute function public.guard_double_draw();

-- ─── Draws that may already be recorded twice. Only looks, changes nothing.
-- No rows = all clear. Otherwise void the wrong one in the app.
with recursive holder(id, cur) as (
  select id, id from public.members
  union
  select h.id, m.replaced_by from holder h join public.members m on m.id = h.cur
  where m.replaced_by is not null and m.transfer_mode = 'buyout'
), draws as (
  select o.*, m.id as holder_id, m.name as holder_name, ceil(m.hands) as owed,
         count(*) over (partition by m.id) as drawn,
         count(*) over (partition by m.id, o.period) as this_month
  from public.payouts o
  join holder h on h.id = o.member_id
  join public.members m on m.id = h.cur and (m.replaced_by is null or m.transfer_mode is distinct from 'buyout')
  where o.kind = 'draw' and o.voided_at is null
)
select p.name as partner, d.holder_name as member, d.period as month, d.net, d.paid_on, d.created_at as recorded_at
from draws d join public.partners p on p.id = d.partner_id
where d.drawn > d.owed
   or (d.this_month > 1 and d.this_month > public.member_draws_in_month(d.holder_id, d.period))
order by p.name, d.holder_name, d.period, d.created_at;
