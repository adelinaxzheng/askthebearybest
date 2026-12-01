-- Demo class. Run after the migration (SQL Editor -> paste -> Run).
--
-- Students join with the first code; TAs and professors join with the owl code. The owl
-- code lets anyone become a moderator, so change it before sharing the site widely:
--   update public.courses set owl_join_code = 'something-private' where name = 'EDUC 1485';

insert into public.courses (name, join_code, owl_join_code)
values ('EDUC 1485', 'EDUC1485', 'EDUC1485-OWL')
on conflict do nothing;

insert into public.sections (course_id, name)
select c.id, s.name
from public.courses c
cross join (values ('Logistics'), ('Readings'), ('Assignments'), ('Discussion')) as s(name)
where c.name = 'EDUC 1485'
on conflict do nothing;
