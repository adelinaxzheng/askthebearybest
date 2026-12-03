-- Feeding: food you earn goes into a private PANTRY; your bear's weight is what you have FED it.
-- Run once in the Supabase SQL Editor, after the earlier migrations.
--
-- Everything earned so far counts as already fed, so nobody's weight changes when this is applied.
-- Re-running it is safe: the one-time backfill only happens the first time.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'fish_fed'
  ) then
    alter table public.enrollments
      add column fish_fed numeric not null default 0 check (fish_fed >= 0),
      add column berries_fed numeric not null default 0 check (berries_fed >= 0);

    -- Keep today's weights: what was earned (each currency floored at 0, as before) is already fed.
    update public.enrollments e set
      fish_fed = greatest(0, coalesce((
        select sum(f.amount) from public.fish_events f
        where f.course_id = e.course_id and f.user_id = e.user_id and f.currency = 'fish'), 0)),
      berries_fed = greatest(0, coalesce((
        select sum(f.amount) from public.fish_events f
        where f.course_id = e.course_id and f.user_id = e.user_id and f.currency = 'berry'), 0));
  end if;
end $$;

-- Public per-person totals are now what has been FED (earned-but-unfed food stays private).
-- The column names are unchanged so the app keeps working.
create or replace view public.bear_stats as
select e.user_id, e.course_id, e.fish_fed as fish_total, e.berries_fed as berry_total
from public.enrollments e
where public.is_member(e.course_id);

-- Earned minus fed, per currency, never below zero. If downvotes later pull earnings under what
-- was already fed, the pantry reads 0 and new earnings first make up the difference.
create or replace function public.pantry_of(cid uuid, uid uuid) returns table (fish numeric, berries numeric)
language sql stable security definer set search_path = '' as $$
  select
    greatest(0, coalesce(sum(f.amount) filter (where f.currency = 'fish'), 0) - e.fish_fed),
    greatest(0, coalesce(sum(f.amount) filter (where f.currency = 'berry'), 0) - e.berries_fed)
  from public.enrollments e
  left join public.fish_events f on f.course_id = e.course_id and f.user_id = e.user_id
  where e.course_id = cid and e.user_id = uid
  group by e.fish_fed, e.berries_fed
$$;

-- My own pantry in a class (nobody else's).
create or replace function public.my_pantry(p_course uuid) returns table (fish numeric, berries numeric)
language sql stable security definer set search_path = '' as $$
  select * from public.pantry_of(p_course, auth.uid())
$$;

-- Feed my bear: 'fish' = one fish, 'berry' = one berry, 'all' = everything in the pantry.
-- Feeding is permanent. Returns what was fed.
create or replace function public.feed_bear(p_course uuid, p_what text) returns table (fed_fish numeric, fed_berries numeric)
language plpgsql security definer set search_path = '' as $$
declare pf numeric; pb numeric; ff numeric := 0; fb numeric := 0;
begin
  if public.require_role(p_course) <> 'student' then raise exception 'Only students have bears to feed.'; end if;
  if p_what not in ('fish', 'berry', 'all') then raise exception 'Choose fish, berry or all.'; end if;
  -- Lock my enrollment so two quick clicks can't spend the same food twice.
  perform 1 from public.enrollments where user_id = auth.uid() and course_id = p_course for update;
  select p.fish, p.berries into pf, pb from public.pantry_of(p_course, auth.uid()) p;
  if p_what = 'fish' then
    if pf < 1 then raise exception 'You need at least 1 fish in your pantry.'; end if;
    ff := 1;
  elsif p_what = 'berry' then
    if pb < 1 then raise exception 'You need at least 1 berry in your pantry.'; end if;
    fb := 1;
  else
    if pf + pb <= 0 then raise exception 'Your pantry is empty. Answer and ask questions to fill it.'; end if;
    ff := pf;
    fb := pb;
  end if;
  update public.enrollments set fish_fed = fish_fed + ff, berries_fed = berries_fed + fb
  where user_id = auth.uid() and course_id = p_course;
  return query select ff, fb;
end $$;

-- The home screen now also reports each class's pantry, and weight comes from what's been fed.
drop function if exists public.my_classes();
create function public.my_classes() returns table (
  course_id uuid, name text, role public.user_role, bear_name text,
  fish_total numeric, berry_total numeric, weight_lbs numeric, tier int, unanswered int,
  pantry_fish numeric, pantry_berries numeric
)
language sql stable security definer set search_path = '' as $$
  select
    c.id, c.name, e.role, e.bear_name, e.fish_fed, e.berries_fed, w.weight,
    (select count(*)::int from unnest(s.bear_tier_thresholds_lbs) th where th <= w.weight),
    (select count(*)::int from public.posts q
      where q.course_id = c.id and q.kind = 'question' and q.deleted_at is null
        and not exists (select 1 from public.posts a where a.parent_id = q.id and a.deleted_at is null)),
    pa.fish, pa.berries
  from public.enrollments e
  join public.courses c on c.id = e.course_id
  join public.course_settings s on s.course_id = c.id
  cross join lateral (select e.fish_fed * s.lbs_per_fish + e.berries_fed * s.lbs_per_berry as weight) w
  cross join lateral public.pantry_of(e.course_id, e.user_id) pa
  where e.user_id = auth.uid()
  order by c.name
$$;

revoke all on function public.pantry_of(uuid, uuid), public.my_pantry(uuid), public.feed_bear(uuid, text), public.my_classes()
  from public, anon, authenticated;
grant execute on function public.my_pantry(uuid), public.feed_bear(uuid, text), public.my_classes() to authenticated;
