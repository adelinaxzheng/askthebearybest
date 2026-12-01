-- Ask the Beary Best: tables, access rules and game logic.
--
-- Run once on an empty Supabase project (SQL Editor -> paste -> Run), or `npx supabase db push`.
-- Design notes:
--   * Clients can only READ (through row level security and two views). Every write goes
--     through the SECURITY DEFINER functions below, which enforce the game rules, so the
--     rules can't be bypassed from the browser.
--   * Fish and berries live in an append-only ledger (fish_events). Weight is computed from it.
--   * Anonymous posts: clients read posts through posts_public, which hides the author from
--     everyone except the author and owls. The ledger is not readable by clients (it would
--     reveal who wrote an anonymous question); bear_stats exposes only per-user totals.

-- ---------------------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------------------
create type public.user_role as enum ('student', 'owl');
create type public.post_kind as enum ('question', 'answer', 'post', 'comment', 'reply', 'announcement');
create type public.currency as enum ('fish', 'berry');

-- ---------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 40)
);
create unique index profiles_username_key on public.profiles (lower(username));

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null,        -- students join with this
  owl_join_code text not null,    -- TAs / professors join with this (keep it private)
  created_at timestamptz not null default now(),
  constraint courses_codes_differ check (upper(join_code) <> upper(owl_join_code))
);
create unique index courses_join_code_key on public.courses (upper(join_code));
create unique index courses_owl_join_code_key on public.courses (upper(owl_join_code));

create table public.course_settings (
  course_id uuid primary key references public.courses on delete cascade,
  lbs_per_fish numeric not null default 5,
  lbs_per_berry numeric not null default 1,
  berries_per_question numeric not null default 1,
  berries_per_question_upvote numeric not null default 1,
  fish_per_answer numeric not null default 1,
  fish_per_answer_upvote numeric not null default 1,
  bear_tier_thresholds_lbs int[] not null default '{20,40,70,100,150,200,300,450,600}'
);

-- One row per person per class: role and bear are per class.
create table public.enrollments (
  user_id uuid not null references public.profiles on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  role public.user_role not null default 'student',
  bear_name text not null default 'Bear',
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);
create index enrollments_course_idx on public.enrollments (course_id);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40)
);
create unique index sections_name_key on public.sections (course_id, lower(name));

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  author_id uuid not null references public.profiles,
  kind public.post_kind not null,
  parent_id uuid references public.posts on delete cascade,
  title text,
  body text not null,
  anonymous boolean not null default false,
  pinned boolean not null default false,
  section_id uuid references public.sections on delete set null,
  owl_score smallint check (owl_score between 0 and 5),
  deleted_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  constraint posts_shape check (
    (kind in ('question', 'post', 'announcement') and parent_id is null and title is not null)
    or (kind in ('answer', 'comment', 'reply') and parent_id is not null)
  ),
  constraint posts_owl_score_answers_only check (owl_score is null or kind = 'answer'),
  constraint posts_section_top_level_only check (section_id is null or parent_id is null)
);
create index posts_course_idx on public.posts (course_id, created_at desc);
create index posts_parent_idx on public.posts (parent_id);

-- A voter's own vote is +1 or -1; no row means 0. Changes are one step at a time (vote_step).
create table public.votes (
  post_id uuid not null references public.posts on delete cascade,
  voter_id uuid not null references public.profiles on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, voter_id)
);
create index votes_course_idx on public.votes (course_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  name text not null,
  multiplier numeric not null check (multiplier >= 1),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  constraint events_window check (ends_at > starts_at)
);
create index events_course_idx on public.events (course_id);

-- Append-only ledger of food earned. `amount` already includes the multiplier.
create table public.fish_events (
  id bigint generated always as identity primary key,
  course_id uuid not null references public.courses on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  currency public.currency not null,
  source text not null check (source in ('post_question', 'post_answer', 'vote', 'owl_score')),
  amount numeric not null,
  multiplier numeric not null default 1,
  post_id uuid references public.posts on delete set null,
  voter_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index fish_events_user_idx on public.fish_events (course_id, user_id);

-- ---------------------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so they can be used inside row level security policies)
-- ---------------------------------------------------------------------------------------
create function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrollments where user_id = auth.uid() and course_id = cid)
$$;

create function public.is_owl(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.enrollments where user_id = auth.uid() and course_id = cid and role = 'owl'
  )
$$;

create function public.shares_course(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.enrollments a
    join public.enrollments b on b.course_id = a.course_id
    where a.user_id = auth.uid() and b.user_id = uid
  )
$$;

-- Returns the caller's role in the class, or raises if they aren't signed in / aren't in it.
create function public.require_role(cid uuid) returns public.user_role
language plpgsql stable security definer set search_path = '' as $$
declare r public.user_role;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select role into r from public.enrollments where user_id = auth.uid() and course_id = cid;
  if r is null then raise exception 'You are not in that class.'; end if;
  return r;
end $$;

-- Highest multiplier among events active right now (1 if none). Overlaps use the max, not the product.
create function public.active_multiplier(cid uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(max(multiplier), 1)
  from public.events
  where course_id = cid and starts_at <= now() and now() < ends_at
$$;

create function public.add_ledger(
  cid uuid, uid uuid, cur public.currency, src text, base numeric, mult numeric, pid uuid, vid uuid
) returns void
language sql security definer set search_path = '' as $$
  insert into public.fish_events (course_id, user_id, currency, source, amount, multiplier, post_id, voter_id)
  values (cid, uid, cur, src, base * mult, mult, pid, vid)
$$;

-- Every class gets default settings.
create function public.create_default_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.course_settings (course_id) values (new.id);
  return new;
end $$;
create trigger courses_default_settings after insert on public.courses
  for each row execute function public.create_default_settings();

-- ---------------------------------------------------------------------------------------
-- Accounts: the app signs people up with a synthetic email derived from their username
-- and passes username / display_name as metadata. This creates their profile.
-- ---------------------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare uname text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    uname,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), uname), 40)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up form say "that username is taken" before creating the account.
create function public.username_available(u text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(trim(u)))
$$;

-- ---------------------------------------------------------------------------------------
-- Read access: row level security + views
-- ---------------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_settings enable row level security;
alter table public.enrollments enable row level security;
alter table public.sections enable row level security;
alter table public.posts enable row level security;
alter table public.votes enable row level security;
alter table public.events enable row level security;
alter table public.fish_events enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_course(id));
create policy courses_read on public.courses for select to authenticated using (public.is_member(id));
create policy course_settings_read on public.course_settings for select to authenticated using (public.is_member(course_id));
create policy enrollments_read on public.enrollments for select to authenticated using (public.is_member(course_id));
create policy sections_read on public.sections for select to authenticated using (public.is_member(course_id));
create policy events_read on public.events for select to authenticated using (public.is_member(course_id));
create policy votes_read on public.votes for select to authenticated using (public.is_member(course_id));
-- posts and fish_events get no client policy at all: they are read through the views below.

-- Posts as the current user is allowed to see them. The author of an anonymous post is
-- hidden from everyone except that author and owls.
create view public.posts_public as
select
  p.id, p.course_id, p.kind, p.parent_id, p.title, p.body, p.anonymous, p.pinned,
  p.section_id, p.owl_score, p.edited_at, p.created_at,
  case
    when p.anonymous and p.author_id <> auth.uid() and not public.is_owl(p.course_id) then null
    else p.author_id
  end as author_id
from public.posts p
where p.deleted_at is null and public.is_member(p.course_id);

-- Per-person totals (each currency floors at 0), only for classes the caller is in.
create view public.bear_stats as
select
  e.user_id,
  e.course_id,
  greatest(0, coalesce(sum(f.amount) filter (where f.currency = 'fish'), 0)) as fish_total,
  greatest(0, coalesce(sum(f.amount) filter (where f.currency = 'berry'), 0)) as berry_total
from public.enrollments e
left join public.fish_events f on f.course_id = e.course_id and f.user_id = e.user_id
where public.is_member(e.course_id)
group by e.user_id, e.course_id;

-- ---------------------------------------------------------------------------------------
-- Write path: every change goes through these functions.
-- ---------------------------------------------------------------------------------------

-- Join a class with its student code or its owl code. Returns the class id.
create function public.join_course(p_code text, p_bear text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.courses; code text := upper(trim(coalesce(p_code, ''))); r public.user_role;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into c from public.courses where upper(join_code) = code or upper(owl_join_code) = code;
  if not found then raise exception 'No class matches that code.'; end if;
  if exists (select 1 from public.enrollments where user_id = auth.uid() and course_id = c.id) then
    raise exception 'You are already in that class.';
  end if;
  r := case when upper(c.owl_join_code) = code then 'owl'::public.user_role else 'student'::public.user_role end;
  insert into public.enrollments (user_id, course_id, role, bear_name)
  values (
    auth.uid(), c.id, r,
    case when r = 'owl' then '' else left(coalesce(nullif(trim(p_bear), ''), 'Bear'), 30) end
  );
  return c.id;
end $$;

-- The home screen: every class I'm in with my bear's totals there.
create function public.my_classes() returns table (
  course_id uuid, name text, role public.user_role, bear_name text,
  fish_total numeric, berry_total numeric, weight_lbs numeric, tier int, unanswered int
)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select c.id as course_id, c.name, e.role, e.bear_name, e.user_id,
      s.lbs_per_fish, s.lbs_per_berry, s.bear_tier_thresholds_lbs
    from public.enrollments e
    join public.courses c on c.id = e.course_id
    join public.course_settings s on s.course_id = c.id
    where e.user_id = auth.uid()
  ), totals as (
    select m.*,
      greatest(0, coalesce((select sum(f.amount) from public.fish_events f
        where f.course_id = m.course_id and f.user_id = m.user_id and f.currency = 'fish'), 0)) as fish_total,
      greatest(0, coalesce((select sum(f.amount) from public.fish_events f
        where f.course_id = m.course_id and f.user_id = m.user_id and f.currency = 'berry'), 0)) as berry_total
    from mine m
  )
  select
    t.course_id, t.name, t.role, t.bear_name, t.fish_total, t.berry_total,
    t.fish_total * t.lbs_per_fish + t.berry_total * t.lbs_per_berry as weight_lbs,
    (select count(*)::int from unnest(t.bear_tier_thresholds_lbs) th
      where th <= t.fish_total * t.lbs_per_fish + t.berry_total * t.lbs_per_berry) as tier,
    (select count(*)::int from public.posts q
      where q.course_id = t.course_id and q.kind = 'question' and q.deleted_at is null
        and not exists (select 1 from public.posts a where a.parent_id = q.id and a.deleted_at is null)) as unanswered
  from totals t
  order by t.name
$$;

-- Start a thread. Questions earn berries; posts and announcements earn nothing.
create function public.create_post(
  p_course uuid, p_kind public.post_kind, p_title text, p_body text,
  p_anonymous boolean default false, p_section uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.user_role; new_id uuid; st public.course_settings; m numeric; sec uuid := p_section;
begin
  r := public.require_role(p_course);
  if p_kind not in ('question', 'post', 'announcement') then raise exception 'Invalid post type.'; end if;
  if p_kind = 'announcement' and r <> 'owl' then raise exception 'Only TAs and professors can post announcements.'; end if;
  if nullif(trim(p_title), '') is null or nullif(trim(p_body), '') is null then
    raise exception 'A title and details are required.';
  end if;
  if sec is not null and not exists (select 1 from public.sections where id = sec and course_id = p_course) then
    sec := null;
  end if;
  insert into public.posts (course_id, author_id, kind, title, body, anonymous, pinned, section_id)
  values (
    p_course, auth.uid(), p_kind, trim(p_title), trim(p_body),
    coalesce(p_anonymous, false) and p_kind <> 'announcement', p_kind = 'announcement', sec
  )
  returning id into new_id;
  if p_kind = 'question' then
    select * into st from public.course_settings where course_id = p_course;
    m := public.active_multiplier(p_course);
    perform public.add_ledger(p_course, auth.uid(), 'berry', 'post_question', st.berries_per_question, m, new_id, null);
  end if;
  return new_id;
end $$;

-- Reply to something. The kind comes from the parent: question -> answer, post -> comment,
-- answer/comment -> reply. Only answers earn fish, and not when you answer your own question.
create function public.create_reply(p_parent uuid, p_body text, p_anonymous boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare par public.posts; k public.post_kind; new_id uuid; st public.course_settings; m numeric;
begin
  select * into par from public.posts where id = p_parent and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  perform public.require_role(par.course_id);
  k := case par.kind
    when 'question' then 'answer'::public.post_kind
    when 'post' then 'comment'::public.post_kind
    when 'answer' then 'reply'::public.post_kind
    when 'comment' then 'reply'::public.post_kind
    else null end;
  if k is null then raise exception 'You can''t reply to this.'; end if;
  if nullif(trim(p_body), '') is null then raise exception 'Write something first.'; end if;
  insert into public.posts (course_id, author_id, kind, parent_id, body, anonymous)
  values (par.course_id, auth.uid(), k, p_parent, trim(p_body), coalesce(p_anonymous, false))
  returning id into new_id;
  if k = 'answer' and par.author_id <> auth.uid() then
    select * into st from public.course_settings where course_id = par.course_id;
    m := public.active_multiplier(par.course_id);
    perform public.add_ledger(par.course_id, auth.uid(), 'fish', 'post_answer', st.fish_per_answer, m, new_id, null);
  end if;
  return new_id;
end $$;

-- Authors can revise their own post (title only for top-level threads).
create function public.edit_post(p_post uuid, p_body text, p_title text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  perform public.require_role(po.course_id);
  if po.author_id <> auth.uid() then raise exception 'Only the author can edit this post.'; end if;
  if nullif(trim(p_body), '') is null then raise exception 'Write something first.'; end if;
  if po.parent_id is null and p_title is not null and nullif(trim(p_title), '') is null then
    raise exception 'The title can''t be empty.';
  end if;
  update public.posts
  set body = trim(p_body),
      title = case when po.parent_id is null and p_title is not null then trim(p_title) else title end,
      edited_at = now()
  where id = p_post;
end $$;

-- Tag (or untag with null) a top-level thread. Author or any owl.
create function public.set_post_section(p_post uuid, p_section uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts; r public.user_role;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  r := public.require_role(po.course_id);
  if po.parent_id is not null then raise exception 'Only top-level posts can be tagged.'; end if;
  if po.author_id <> auth.uid() and r <> 'owl' then raise exception 'Only the author or an owl can change the section.'; end if;
  if p_section is not null and not exists (select 1 from public.sections where id = p_section and course_id = po.course_id) then
    raise exception 'Unknown section.';
  end if;
  update public.posts set section_id = p_section where id = p_post;
end $$;

-- A vote moves one step at a time: -1 <-> 0 <-> +1. p_dir is +1 (up arrow) or -1 (down arrow).
create function public.vote_step(p_post uuid, p_dir int) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts; prev int; nxt int; st public.course_settings; mult numeric; unit numeric;
begin
  if p_dir not in (-1, 1) then raise exception 'Invalid vote.'; end if;
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  perform public.require_role(po.course_id);
  if po.author_id = auth.uid() then raise exception 'You can''t vote on your own post.'; end if;
  if po.kind in ('announcement', 'reply') then raise exception 'This can''t be voted on.'; end if;
  select value into prev from public.votes where post_id = p_post and voter_id = auth.uid();
  prev := coalesce(prev, 0);
  nxt := prev + p_dir;
  if nxt not between -1 and 1 then
    raise exception 'You''ve already voted that way. Use the other arrow to undo.';
  end if;
  if nxt = 0 then
    delete from public.votes where post_id = p_post and voter_id = auth.uid();
  else
    insert into public.votes (post_id, voter_id, course_id, value) values (p_post, auth.uid(), po.course_id, nxt)
    on conflict (post_id, voter_id) do update set value = excluded.value;
  end if;
  -- Only questions (berries) and answers (fish) earn food; votes elsewhere just sort the feed.
  if po.kind in ('question', 'answer') then
    select * into st from public.course_settings where course_id = po.course_id;
    unit := case when po.kind = 'question' then st.berries_per_question_upvote else st.fish_per_answer_upvote end;
    if prev = 0 then
      mult := public.active_multiplier(po.course_id);
    else -- reversals reuse the original multiplier so they net to zero
      select multiplier into mult from public.fish_events
      where source = 'vote' and post_id = p_post and voter_id = auth.uid() order by id desc limit 1;
      mult := coalesce(mult, 1);
    end if;
    perform public.add_ledger(
      po.course_id, po.author_id,
      case when po.kind = 'question' then 'berry'::public.currency else 'fish'::public.currency end,
      'vote', p_dir * unit, mult, p_post, auth.uid()
    );
  end if;
end $$;

-- Owl base score 0-5 (null clears it) on a student's answer. Only the change is written to the ledger.
create function public.set_owl_score(p_post uuid, p_score int) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts; delta int; m numeric;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  if public.require_role(po.course_id) <> 'owl' then raise exception 'Only TAs and professors can score answers.'; end if;
  if po.kind <> 'answer' then raise exception 'Only answers can be scored.'; end if;
  if exists (select 1 from public.enrollments where user_id = po.author_id and course_id = po.course_id and role = 'owl') then
    raise exception 'Owls can''t score another owl''s answer.';
  end if;
  if p_score is not null and p_score not between 0 and 5 then raise exception 'Scores run from 0 to 5.'; end if;
  delta := coalesce(p_score, 0) - coalesce(po.owl_score, 0);
  update public.posts set owl_score = p_score where id = p_post;
  if delta <> 0 then
    m := public.active_multiplier(po.course_id);
    perform public.add_ledger(po.course_id, po.author_id, 'fish', 'owl_score', delta, m, p_post, null);
  end if;
end $$;

create function public.toggle_pin(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  if public.require_role(po.course_id) <> 'owl' then raise exception 'Only TAs and professors can pin posts.'; end if;
  if po.parent_id is not null then raise exception 'Only top-level posts can be pinned.'; end if;
  update public.posts set pinned = not pinned where id = p_post;
end $$;

-- Soft delete a post and everything under it. Food already earned is kept (known simplification).
create function public.delete_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  if public.require_role(po.course_id) <> 'owl' then raise exception 'Only TAs and professors can delete posts.'; end if;
  with recursive tree as (
    select id from public.posts where id = p_post
    union all
    select c.id from public.posts c join tree t on c.parent_id = t.id
  )
  update public.posts set deleted_at = now() where id in (select id from tree) and deleted_at is null;
end $$;

create function public.add_section(p_course uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare n text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); new_id uuid;
begin
  if public.require_role(p_course) <> 'owl' then raise exception 'Only TAs and professors can manage sections.'; end if;
  if n = '' then raise exception 'Give the section a name.'; end if;
  if exists (select 1 from public.sections where course_id = p_course and lower(name) = lower(n)) then
    raise exception 'A section with that name already exists.';
  end if;
  insert into public.sections (course_id, name) values (p_course, n) returning id into new_id;
  return new_id;
end $$;

create function public.rename_section(p_section uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sections; n text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select * into s from public.sections where id = p_section;
  if not found then raise exception 'Unknown section.'; end if;
  if public.require_role(s.course_id) <> 'owl' then raise exception 'Only TAs and professors can manage sections.'; end if;
  if n = '' then raise exception 'Give the section a name.'; end if;
  if exists (select 1 from public.sections where course_id = s.course_id and id <> s.id and lower(name) = lower(n)) then
    raise exception 'A section with that name already exists.';
  end if;
  update public.sections set name = n where id = p_section;
end $$;

-- Deleting a section keeps its threads; they just lose the tag (on delete set null).
create function public.delete_section(p_section uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sections;
begin
  select * into s from public.sections where id = p_section;
  if not found then return; end if;
  if public.require_role(s.course_id) <> 'owl' then raise exception 'Only TAs and professors can manage sections.'; end if;
  delete from public.sections where id = p_section;
end $$;

create function public.add_event(p_course uuid, p_name text, p_multiplier numeric, p_hours int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if public.require_role(p_course) <> 'owl' then raise exception 'Only TAs and professors can create events.'; end if;
  if nullif(trim(p_name), '') is null then raise exception 'Give the event a name.'; end if;
  if p_multiplier is null or p_multiplier < 1 then raise exception 'The multiplier must be at least 1.'; end if;
  if p_hours is null or p_hours < 1 then raise exception 'The event must last at least an hour.'; end if;
  insert into public.events (course_id, name, multiplier, starts_at, ends_at)
  values (p_course, trim(p_name), p_multiplier, now(), now() + make_interval(hours => p_hours))
  returning id into new_id;
  return new_id;
end $$;

create function public.remove_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ev public.events;
begin
  select * into ev from public.events where id = p_event;
  if not found then return; end if;
  if public.require_role(ev.course_id) <> 'owl' then raise exception 'Only TAs and professors can manage events.'; end if;
  delete from public.events where id = p_event;
end $$;

-- ---------------------------------------------------------------------------------------
-- Grants. Start from nothing, then open exactly what the app needs.
-- ---------------------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.course_settings, public.enrollments, public.sections,
  public.events, public.votes to authenticated;
-- Members can see a class's name but never its join codes.
grant select (id, name, created_at) on public.courses to authenticated;
grant select on public.posts_public, public.bear_stats to authenticated;

grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function
  public.join_course(text, text), public.my_classes(),
  public.create_post(uuid, public.post_kind, text, text, boolean, uuid),
  public.create_reply(uuid, text, boolean), public.edit_post(uuid, text, text),
  public.set_post_section(uuid, uuid), public.vote_step(uuid, int), public.set_owl_score(uuid, int),
  public.toggle_pin(uuid), public.delete_post(uuid),
  public.add_section(uuid, text), public.rename_section(uuid, text), public.delete_section(uuid),
  public.add_event(uuid, text, numeric, int), public.remove_event(uuid),
  public.is_member(uuid), public.is_owl(uuid), public.shares_course(uuid)
to authenticated;
