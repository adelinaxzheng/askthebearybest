-- Owl progression: every N answers (default 2) to OTHER people's questions levels an owl up
-- through ten owls, from a baby owl to a wise old one. Run once, after the feeding migration.
-- Safe to re-run.

alter table public.course_settings
  add column if not exists answers_per_owl_level int not null default 2 check (answers_per_owl_level >= 1);

-- Answers an owl has given to questions somebody else asked (deleted answers and answers to
-- one's own questions don't count). Only answers for classes the caller is in (views call
-- functions with the caller's rights, so the function guards itself).
create or replace function public.owl_answer_count(cid uuid, uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
  from public.posts a
  join public.posts q on q.id = a.parent_id
  where a.course_id = cid and a.author_id = uid and a.kind = 'answer'
    and a.deleted_at is null and q.author_id <> uid
    and public.is_member(cid)
$$;

-- Everyone in a class can see its owls' answer counts (the level is worked out from this).
create or replace view public.owl_stats as
select e.user_id, e.course_id, public.owl_answer_count(e.course_id, e.user_id) as answers
from public.enrollments e
where e.role = 'owl' and public.is_member(e.course_id);

-- The home screen also reports an owl's level (0 = baby owl ... 9 = wise old owl).
drop function if exists public.my_classes();
create function public.my_classes() returns table (
  course_id uuid, name text, role public.user_role, bear_name text,
  fish_total numeric, berry_total numeric, weight_lbs numeric, tier int, unanswered int,
  pantry_fish numeric, pantry_berries numeric, owl_level int
)
language sql stable security definer set search_path = '' as $$
  select
    c.id, c.name, e.role, e.bear_name, e.fish_fed, e.berries_fed, w.weight,
    (select count(*)::int from unnest(s.bear_tier_thresholds_lbs) th where th <= w.weight),
    (select count(*)::int from public.posts q
      where q.course_id = c.id and q.kind = 'question' and q.deleted_at is null
        and not exists (select 1 from public.posts a where a.parent_id = q.id and a.deleted_at is null)),
    pa.fish, pa.berries,
    case when e.role = 'owl'
      then least(9, public.owl_answer_count(c.id, e.user_id) / s.answers_per_owl_level)
      else 0 end
  from public.enrollments e
  join public.courses c on c.id = e.course_id
  join public.course_settings s on s.course_id = c.id
  cross join lateral (select e.fish_fed * s.lbs_per_fish + e.berries_fed * s.lbs_per_berry as weight) w
  cross join lateral public.pantry_of(e.course_id, e.user_id) pa
  where e.user_id = auth.uid()
  order by c.name
$$;

revoke all on function public.owl_answer_count(uuid, uuid), public.my_classes() from public, anon, authenticated;
grant execute on function public.owl_answer_count(uuid, uuid), public.my_classes() to authenticated;
grant select on public.owl_stats to authenticated;
