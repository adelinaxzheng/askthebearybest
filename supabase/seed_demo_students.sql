-- OPTIONAL demo data: three students with bears of very different sizes, so the EDUC 1485
-- leaderboard has something on it. Run AFTER all migrations (it needs the feeding migration,
-- which stores each bear's fed weight). Safe to re-run: it resets these three bears.
--
--   Student #1  Nibbles    4 fish +  3 berries =  23 lbs   (a skinny cub)
--   Student #2  Biscuit   30 fish + 10 berries = 160 lbs   (well fed)
--   Student #3  Grizzly  100 fish + 40 berries = 540 lbs   (a heavyweight)
--
-- These are placeholder accounts: they have no password, so nobody can sign in as them.
-- To remove them later:
--   delete from auth.users where email like 'student\_%@askthebeary.example.com';

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-00000000d001', 'authenticated', 'authenticated',
   'student_1@askthebeary.example.com', null, now(), '{"provider":"email","providers":["email"]}',
   '{"username":"student_1","display_name":"Student #1"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-00000000d002', 'authenticated', 'authenticated',
   'student_2@askthebeary.example.com', null, now(), '{"provider":"email","providers":["email"]}',
   '{"username":"student_2","display_name":"Student #2"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-00000000d003', 'authenticated', 'authenticated',
   'student_3@askthebeary.example.com', null, now(), '{"provider":"email","providers":["email"]}',
   '{"username":"student_3","display_name":"Student #3"}', now(), now(), '', '', '', '')
on conflict (id) do nothing;   -- the sign-up trigger creates each profile

insert into public.enrollments (user_id, course_id, role, bear_name, fish_fed, berries_fed)
select v.id::uuid, c.id, 'student', v.bear, v.fish, v.berries
from (values
  ('00000000-0000-4000-8000-00000000d001', 'Nibbles',   4,   3),
  ('00000000-0000-4000-8000-00000000d002', 'Biscuit',  30,  10),
  ('00000000-0000-4000-8000-00000000d003', 'Grizzly', 100,  40)
) as v(id, bear, fish, berries)
cross join public.courses c
where c.name = 'EDUC 1485'
on conflict (user_id, course_id) do update
  set bear_name = excluded.bear_name, fish_fed = excluded.fish_fed, berries_fed = excluded.berries_fed;
