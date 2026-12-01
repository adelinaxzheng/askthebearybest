-- Make class codes forgiving: ignore case, spaces and hyphens, so EDUC1485, educ-1485 and
-- "EDUC 1485" all match. Run this once in the SQL Editor (safe to re-run).
create or replace function public.join_course(p_code text, p_bear text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.courses;
  code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
  r public.user_role;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if code = '' then raise exception 'Enter a class code.'; end if;
  select * into c from public.courses
  where regexp_replace(upper(join_code), '[^A-Z0-9]', '', 'g') = code
     or regexp_replace(upper(owl_join_code), '[^A-Z0-9]', '', 'g') = code
  limit 1;
  if not found then raise exception 'No class matches that code.'; end if;
  if exists (select 1 from public.enrollments where user_id = auth.uid() and course_id = c.id) then
    raise exception 'You are already in that class.';
  end if;
  r := case when regexp_replace(upper(c.owl_join_code), '[^A-Z0-9]', '', 'g') = code
            then 'owl'::public.user_role else 'student'::public.user_role end;
  insert into public.enrollments (user_id, course_id, role, bear_name)
  values (
    auth.uid(), c.id, r,
    case when r = 'owl' then '' else left(coalesce(nullif(trim(p_bear), ''), 'Bear'), 30) end
  );
  return c.id;
end $$;

revoke all on function public.join_course(text, text) from public, anon;
grant execute on function public.join_course(text, text) to authenticated;
