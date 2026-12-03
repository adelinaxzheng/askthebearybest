-- Two changes to posting. Run once, after the earlier migrations. Safe to re-run.
--   1. A top-level post (question, general post, announcement) only needs a title: the body is optional.
--   2. A general post now earns berries too (setting `berries_per_post`, default 1), like a question.
--      Comments, replies and votes on general posts still earn nothing.

alter table public.course_settings
  add column if not exists berries_per_post numeric not null default 1;

create or replace function public.create_post(
  p_course uuid, p_kind public.post_kind, p_title text, p_body text,
  p_anonymous boolean default false, p_section uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.user_role; new_id uuid; st public.course_settings; m numeric; sec uuid := p_section;
begin
  r := public.require_role(p_course);
  if p_kind not in ('question', 'post', 'announcement') then raise exception 'Invalid post type.'; end if;
  if p_kind = 'announcement' and r <> 'owl' then raise exception 'Only TAs and professors can post announcements.'; end if;
  if nullif(trim(p_title), '') is null then raise exception 'A title is required.'; end if;
  if sec is not null and not exists (select 1 from public.sections where id = sec and course_id = p_course) then
    sec := null;
  end if;
  insert into public.posts (course_id, author_id, kind, title, body, anonymous, pinned, section_id)
  values (
    p_course, auth.uid(), p_kind, trim(p_title), coalesce(trim(p_body), ''),
    coalesce(p_anonymous, false) and p_kind <> 'announcement', p_kind = 'announcement', sec
  )
  returning id into new_id;
  -- Starting a question or a general post earns berries (announcements earn nothing).
  -- Both use the ledger source 'post_question', which just means "started a thread".
  if p_kind in ('question', 'post') then
    select * into st from public.course_settings where course_id = p_course;
    m := public.active_multiplier(p_course);
    perform public.add_ledger(
      p_course, auth.uid(), 'berry', 'post_question',
      case when p_kind = 'question' then st.berries_per_question else st.berries_per_post end,
      m, new_id, null
    );
  end if;
  return new_id;
end $$;

-- Authors can revise their own post. The body may be emptied on a top-level post, not on a reply.
create or replace function public.edit_post(p_post uuid, p_body text, p_title text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare po public.posts;
begin
  select * into po from public.posts where id = p_post and deleted_at is null;
  if not found then raise exception 'That post is no longer available.'; end if;
  perform public.require_role(po.course_id);
  if po.author_id <> auth.uid() then raise exception 'Only the author can edit this post.'; end if;
  if po.parent_id is not null and nullif(trim(p_body), '') is null then raise exception 'Write something first.'; end if;
  if po.parent_id is null and p_title is not null and nullif(trim(p_title), '') is null then
    raise exception 'The title can''t be empty.';
  end if;
  update public.posts
  set body = coalesce(trim(p_body), ''),
      title = case when po.parent_id is null and p_title is not null then trim(p_title) else title end,
      edited_at = now()
  where id = p_post;
end $$;

revoke all on function public.create_post(uuid, public.post_kind, text, text, boolean, uuid), public.edit_post(uuid, text, text)
  from public, anon;
grant execute on function public.create_post(uuid, public.post_kind, text, text, boolean, uuid), public.edit_post(uuid, text, text)
  to authenticated;
