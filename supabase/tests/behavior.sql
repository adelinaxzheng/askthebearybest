-- LOCAL TESTING ONLY. Behavior tests for the migration, run on a scratch Postgres that has
-- had local_stub.sql, the migration and seed.sql applied (see reset_local.sh and run_tests.sh).
-- Everything runs in one transaction that is rolled back at the end.
begin;

create schema t;
grant usage on schema t to anon, authenticated;

-- Act as a signed-in user / as anon / back to the superuser.
create function t.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function t.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function t.reset() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
end $$;
-- Expect a statement to fail with a message containing `frag`.
create function t.fails(stmt text, frag text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if position(lower(frag) in lower(sqlerrm)) = 0 then
      raise exception 'wrong error for [%]: got "%", wanted "%"', stmt, sqlerrm, frag;
    end if;
    return;
  end;
  raise exception 'expected failure but succeeded: [%] (wanted "%")', stmt, frag;
end $$;
grant execute on all functions in schema t to anon, authenticated;
-- Ledger totals (superuser only: clients can't read the ledger).
create function t.fish(uid uuid) returns numeric language sql as $$
  select coalesce(sum(amount) filter (where currency = 'fish'), 0) from public.fish_events where user_id = uid $$;
create function t.berries(uid uuid) returns numeric language sql as $$
  select coalesce(sum(amount) filter (where currency = 'berry'), 0) from public.fish_events where user_id = uid $$;

do $$
declare
  maya uuid := '00000000-0000-0000-0000-00000000000a';
  sam uuid := '00000000-0000-0000-0000-00000000000b';
  alex uuid := '00000000-0000-0000-0000-00000000000c';
  riley uuid := '00000000-0000-0000-0000-00000000000d';   -- owl (TA)
  lin uuid := '00000000-0000-0000-0000-00000000000e';     -- owl (professor)
  mallory uuid := '00000000-0000-0000-0000-00000000000f'; -- never joins
  cid uuid;
  q uuid; q2 uuid; q3 uuid; ann uuid; post1 uuid;
  a_sam uuid; a_sam2 uuid; a_maya uuid; a_lin uuid; a_alex uuid; r1 uuid; c1 uuid;
  v uuid; k public.post_kind; s_exams uuid; s_mid uuid; ev uuid; n int; ts timestamptz;
  mc record;
begin
  select id into cid from public.courses where name = 'EDUC 1485';

  ---------------------------------------------------------------- accounts
  insert into auth.users (id, email, raw_user_meta_data) values
    (maya, 'maya@x', '{"username":"Maya","display_name":"Maya P"}'),
    (sam, 'sam@x', '{"username":"sam_s","display_name":"Sam"}'),
    (alex, 'alex@x', '{"username":"alex","display_name":""}'),
    (riley, 'riley@x', '{"username":"riley","display_name":"Riley (TA)"}'),
    (lin, 'lin@x', '{"username":"prof_lin","display_name":"Prof. Lin"}'),
    (mallory, 'mal@x', '{"username":"mallory","display_name":"Mallory"}');
  assert (select username from public.profiles where id = maya) = 'maya', 'username is stored lowercase';
  assert (select display_name from public.profiles where id = alex) = 'alex', 'blank display name falls back to username';
  perform t.fails($q$insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'd@x', '{"username":"MAYA"}')$q$, 'duplicate key');
  perform t.fails($q$insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'e@x', '{"username":"a b"}')$q$, 'profiles_username_format');
  perform t.as_anon();
  assert public.username_available('zed') = true and public.username_available('MAYA') = false, 'username_available';
  perform t.fails($q$select * from public.profiles$q$, 'permission denied');
  perform t.fails($q$select * from public.my_classes()$q$, 'permission denied');
  perform t.reset();

  ---------------------------------------------------------------- joining
  perform t.as_user(maya);
  perform t.fails($q$select public.join_course('nope', 'x')$q$, 'No class matches');
  assert public.join_course(' educ1485 ', 'Honey') = cid, 'join is case and space insensitive';
  perform t.fails($q$select public.join_course('EDUC1485', 'x')$q$, 'already in');
  perform t.as_user(sam);   perform public.join_course('EDUC-1485', 'Mochi');          -- hyphen is ignored
  perform t.as_user(alex);  perform public.join_course('educ 1485', '');              -- so are spaces and case
  perform t.fails($q$select public.join_course('  - ', 'x')$q$, 'Enter a class code');
  perform t.as_user(riley); perform public.join_course('EDUC1485-OWL', 'ignored');
  perform t.as_user(mallory); perform t.fails($q$select public.join_course('EDUC1485OWLS', 'x')$q$, 'No class matches'); -- not a prefix match
  perform t.as_user(lin);   perform public.join_course('educ1485-owl', null);
  perform t.reset();
  assert (select bear_name from public.enrollments where user_id = alex) = 'Bear', 'default bear name';
  assert (select role from public.enrollments where user_id = riley) = 'owl', 'the owl code makes an owl';
  assert (select bear_name from public.enrollments where user_id = riley) = '', 'owls get no bear';

  ---------------------------------------------------------------- read access
  perform t.as_user(maya);
  perform t.fails($q$select * from public.posts$q$, 'permission denied');
  perform t.fails($q$select * from public.fish_events$q$, 'permission denied');
  perform t.fails($q$select join_code from public.courses$q$, 'permission denied');
  perform t.fails($q$select owl_join_code from public.courses$q$, 'permission denied');
  perform t.fails($q$insert into public.posts (course_id, author_id, kind, title, body) values (gen_random_uuid(), gen_random_uuid(), 'question', 't', 'b')$q$, 'permission denied');
  perform t.fails($q$update public.enrollments set role = 'owl'$q$, 'permission denied');
  perform t.fails($q$insert into public.enrollments (user_id, course_id, role) values (gen_random_uuid(), gen_random_uuid(), 'owl')$q$, 'permission denied');
  perform t.fails($q$insert into public.fish_events (course_id, user_id, currency, source, amount) values (gen_random_uuid(), gen_random_uuid(), 'fish', 'vote', 99)$q$, 'permission denied');
  select count(*) into n from public.courses;  assert n = 1, 'members see their class';
  select count(*) into n from public.profiles; assert n = 5, 'classmates are visible, outsiders are not';
  perform t.as_user(mallory);
  select count(*) into n from public.courses;     assert n = 0, 'an outsider sees no classes';
  select count(*) into n from public.enrollments; assert n = 0, 'an outsider sees no roster';
  select count(*) into n from public.bear_stats;  assert n = 0, 'an outsider sees no stats';
  perform t.fails(format($q$select public.create_post(%L, 'question', 't', 'b')$q$, cid), 'not in that class');
  perform t.reset();

  ---------------------------------------------------------------- posting and anonymity
  perform t.as_user(maya);
  q := public.create_post(cid, 'question', ' Why heaps? ', 'details', true, null);
  assert (select title from public.posts_public where id = q) = 'Why heaps?', 'the title is trimmed';
  perform t.fails(format($q$select public.create_post(%L, 'announcement', 't', 'b')$q$, cid), 'announcements');
  perform t.fails(format($q$select public.create_post(%L, 'answer', 't', 'b')$q$, cid), 'Invalid post type');
  perform t.fails(format($q$select public.create_post(%L, 'question', '  ', 'b')$q$, cid), 'required');
  perform t.reset();
  assert t.berries(maya) = 1, 'asking earns a berry';
  perform t.as_user(riley);
  ann := public.create_post(cid, 'announcement', 'Welcome', 'Read the syllabus', true, null);
  assert (select pinned and not anonymous from public.posts_public where id = ann), 'announcements start pinned and are never anonymous';
  perform t.reset();
  assert t.berries(riley) = 0, 'announcements earn nothing';
  perform t.as_user(sam);
  select author_id into v from public.posts_public where id = q;
  assert v is null, 'students cannot see who wrote an anonymous post';
  post1 := public.create_post(cid, 'post', 'Study group?', 'anyone?', false, null);
  perform t.as_user(maya);
  select author_id into v from public.posts_public where id = q;
  assert v = maya, 'authors see themselves';
  perform t.as_user(riley);
  select author_id into v from public.posts_public where id = q;
  assert v = maya, 'owls see anonymous authors';
  perform t.reset();
  assert t.berries(sam) = 1, 'a general post earns a berry';

  ---------------------------------------------------------------- posts without a body
  perform t.as_user(alex);
  declare nb uuid; nb2 uuid; before_b numeric; begin
    perform t.reset(); before_b := t.berries(alex); perform t.as_user(alex);
    nb := public.create_post(cid, 'post', 'Title only', '', false, null);
    nb2 := public.create_post(cid, 'question', 'Question with no details', null, false, null);
    assert (select body from public.posts_public where id = nb) = '' and (select body from public.posts_public where id = nb2) = '', 'the body is optional';
    perform t.fails(format($q$select public.create_post(%L, 'post', '  ', 'has a body')$q$, cid), 'title is required');
    perform t.reset();
    assert t.berries(alex) = before_b + 2, 'a general post and a question each earn a berry';
    perform t.as_user(riley);
    perform public.delete_post(nb); perform public.delete_post(nb2);
    perform t.reset();
    update public.fish_events set amount = 0 where user_id = alex and post_id in (nb, nb2);   -- keep later totals as they were
  end;
  perform t.reset();

  ---------------------------------------------------------------- replies
  perform t.as_user(sam);
  a_sam := public.create_reply(q, 'because trees', false);
  perform t.reset();
  assert t.fish(sam) = 1, 'answering earns a fish';
  perform t.as_user(maya);
  a_maya := public.create_reply(q, 'I figured it out', false);
  perform t.reset();
  assert t.fish(maya) = 0, 'answering your own question earns nothing';
  perform t.as_user(alex);
  r1 := public.create_reply(a_sam, 'thanks!', false);
  c1 := public.create_reply(post1, 'count me in', false);
  select kind into k from public.posts_public where id = r1; assert k = 'reply', 'a reply under an answer is a reply';
  select kind into k from public.posts_public where id = c1; assert k = 'comment', 'a reply under a post is a comment';
  perform t.fails(format($q$select public.create_reply(%L, 'nested')$q$, r1), 'can''t reply');
  perform t.fails(format($q$select public.create_reply(%L, 'x')$q$, ann), 'can''t reply');
  perform t.fails(format($q$select public.create_reply(%L, '  ')$q$, q), 'Write something');
  perform t.reset();
  assert t.fish(alex) = 0, 'replies and comments earn nothing';

  ---------------------------------------------------------------- voting, one step at a time
  perform t.as_user(sam);
  perform t.fails(format($q$select public.vote_step(%L, 1)$q$, a_sam), 'own post');
  perform t.fails(format($q$select public.vote_step(%L, 1)$q$, ann), 'can''t be voted');
  perform t.fails(format($q$select public.vote_step(%L, 1)$q$, r1), 'can''t be voted');
  perform t.fails(format($q$select public.vote_step(%L, 2)$q$, q), 'Invalid vote');
  perform public.vote_step(q, 1);                       -- sam upvotes maya's question
  perform t.reset();
  assert t.berries(maya) = 2, 'a question upvote earns a berry';
  perform t.as_user(sam);
  perform t.fails(format($q$select public.vote_step(%L, 1)$q$, q), 'already voted');
  perform public.vote_step(q, -1);                      -- back to 0
  perform public.vote_step(q, -1);                      -- now a downvote
  perform t.fails(format($q$select public.vote_step(%L, -1)$q$, q), 'already voted');
  perform t.reset();
  assert t.berries(maya) = 0, 'a downvote costs a berry: 1 + 1 - 1 - 1';
  perform t.as_user(sam); perform public.vote_step(q, 1); perform public.vote_step(q, 1); perform t.reset();
  assert t.berries(maya) = 2, 'down then two ups lands on +1';

  perform t.as_user(maya);
  perform public.vote_step(a_sam, 1);
  perform t.fails(format($q$select public.vote_step(%L, 1)$q$, a_sam), 'already voted');
  perform t.reset();
  assert t.fish(sam) = 2, 'an answer upvote earns a fish (1 for answering + 1)';
  perform t.as_user(alex);
  perform public.vote_step(post1, 1);
  perform t.reset();
  assert t.berries(sam) = 1 and t.fish(sam) = 2, 'votes on general posts earn nothing (only the berry for posting)';
  assert (select count(*) from public.votes where post_id = post1) = 1, 'but the vote is stored';

  ---------------------------------------------------------------- events and multipliers
  perform t.as_user(maya);
  perform t.fails(format($q$select public.add_event(%L, 'x', 2, 5)$q$, cid), 'TAs and professors');
  perform t.as_user(riley);
  perform t.fails(format($q$select public.add_event(%L, 'bad', 0.5, 5)$q$, cid), 'at least 1');
  ev := public.add_event(cid, 'Finals eve', 2, 24);
  perform public.add_event(cid, 'Smaller', 1.5, 24);    -- overlap: the highest multiplier wins, not the product
  perform t.as_user(alex);
  q2 := public.create_post(cid, 'question', 'Alex asks', 'body', false, null);
  perform t.reset();
  assert t.berries(alex) = 2, 'berries double during a 2x event (max of overlaps, not 3x)';
  perform t.as_user(sam);
  a_sam2 := public.create_reply(q2, 'sam answers again', false);
  perform t.reset();
  assert t.fish(sam) = 4, 'answers double during the event';
  perform t.as_user(maya);
  perform public.vote_step(a_sam2, 1);
  perform t.reset();
  assert t.fish(sam) = 6, 'votes double during the event';
  update public.events set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day';
  perform t.as_user(maya);
  perform public.vote_step(a_sam2, -1);                 -- the reversal reuses the original 2x
  perform t.reset();
  assert t.fish(sam) = 4, 'a reversal nets to zero even after the event ended';
  perform t.as_user(alex);
  perform public.vote_step(a_sam2, 1);                  -- a new vote after the event is 1x
  perform t.reset();
  assert t.fish(sam) = 5, 'new votes after the event are 1x';
  perform t.as_user(riley);
  perform public.remove_event(ev);
  perform t.reset();
  delete from public.events;

  ---------------------------------------------------------------- owl scoring
  perform t.as_user(lin);
  a_lin := public.create_reply(q2, 'professor answer', false);
  perform t.as_user(riley);
  perform t.fails(format($q$select public.set_owl_score(%L, 4)$q$, a_lin), 'another owl');
  perform t.fails(format($q$select public.set_owl_score(%L, 4)$q$, q), 'Only answers');
  perform t.fails(format($q$select public.set_owl_score(%L, 6)$q$, a_sam), '0 to 5');
  perform t.as_user(maya);
  perform t.fails(format($q$select public.set_owl_score(%L, 4)$q$, a_sam), 'TAs and professors');
  perform t.as_user(riley);
  perform public.set_owl_score(a_sam, 5);
  perform t.reset();
  assert t.fish(sam) = 10, 'an owl score adds fish';
  perform t.as_user(riley); perform public.set_owl_score(a_sam, 3); perform t.reset();
  assert t.fish(sam) = 8, 're-scoring writes only the difference';
  perform t.as_user(riley); perform public.set_owl_score(a_sam, null); perform t.reset();
  assert t.fish(sam) = 5, 'clearing a score takes it back';
  perform t.as_user(riley); perform public.set_owl_score(a_sam, 4); perform t.reset();
  assert (select owl_score from public.posts where id = a_sam) = 4, 'the score is stored';

  ---------------------------------------------------------------- revising
  perform t.as_user(sam);
  perform t.fails(format($q$select public.edit_post(%L, 'hax', 'hax')$q$, q), 'Only the author');
  perform t.as_user(maya);
  perform public.edit_post(q, ' new details ', ' New title ');
  assert (select title || '|' || body from public.posts_public where id = q) = 'New title|new details', 'the author can revise';
  assert (select edited_at is not null from public.posts_public where id = q), 'edits are stamped';
  perform t.fails(format($q$select public.edit_post(%L, 'x', '  ')$q$, q), 'title');
  perform public.edit_post(q, '   ', null);
  assert (select body from public.posts_public where id = q) = '', 'a top-level post can lose its body';
  perform t.as_user(sam);
  perform t.fails(format($q$select public.edit_post(%L, '  ', null)$q$, a_sam), 'Write something');   -- an answer cannot be emptied
  perform public.edit_post(a_sam, 'better answer', 'ignored title');
  assert (select title is null and body = 'better answer' from public.posts_public where id = a_sam), 'answers have no title';

  ---------------------------------------------------------------- sections
  perform t.as_user(riley);
  s_exams := public.add_section(cid, '  Exams  ');
  perform t.fails(format($q$select public.add_section(%L, 'exams')$q$, cid), 'already exists');
  perform t.fails(format($q$select public.add_section(%L, '   ')$q$, cid), 'name');
  perform t.as_user(maya);
  perform t.fails(format($q$select public.add_section(%L, 'Mine')$q$, cid), 'TAs and professors');
  perform public.set_post_section(q, s_exams);
  perform t.as_user(sam);
  perform t.fails(format($q$select public.set_post_section(%L, %L)$q$, q, s_exams), 'author or an owl');
  perform t.as_user(riley);
  s_mid := public.add_section(cid, 'Midterm');
  perform public.rename_section(s_mid, 'Midterm 1');
  perform t.fails(format($q$select public.rename_section(%L, 'exams')$q$, s_mid), 'already exists');
  perform public.set_post_section(q, s_mid);
  perform t.fails(format($q$select public.set_post_section(%L, %L)$q$, a_sam, s_mid), 'top-level');
  perform t.fails(format($q$select public.set_post_section(%L, gen_random_uuid())$q$, q), 'Unknown section');
  assert (select section_id from public.posts_public where id = q) = s_mid, 'owls can re-tag a thread';
  perform public.delete_section(s_mid);
  assert (select section_id is null from public.posts_public where id = q), 'deleting a section untags its threads';
  assert exists (select 1 from public.posts_public where id = q), 'and keeps them';
  select count(*) into n from public.sections; assert n = 5, 'seeded sections plus Exams';

  ---------------------------------------------------------------- pin and delete
  perform t.as_user(sam);
  perform t.fails(format($q$select public.toggle_pin(%L)$q$, q), 'TAs and professors');
  perform t.fails(format($q$select public.delete_post(%L)$q$, q), 'TAs and professors');
  perform t.as_user(riley);
  perform public.toggle_pin(q);
  assert (select pinned from public.posts_public where id = q), 'owls can pin';
  perform t.fails(format($q$select public.toggle_pin(%L)$q$, a_sam), 'top-level');

  ---------------------------------------------------------------- home screen and stats
  q3 := null;
  perform t.as_user(sam);
  q3 := public.create_post(cid, 'question', 'Sam asks', 'body', false, null);
  perform t.as_user(maya);
  select * into mc from public.my_classes();
  assert mc.name = 'EDUC 1485' and mc.role = 'student' and mc.bear_name = 'Honey', 'my_classes basics';
  assert mc.weight_lbs = mc.fish_total * 5 + mc.berry_total, 'my_classes weight';
  assert mc.unanswered = 1, 'my_classes counts unanswered questions (just q3 so far; q and q2 have answers)';
  select count(*) into n from public.bear_stats; assert n = 5, 'members see everyone''s stats';
  select count(*) into n from public.votes;      assert n > 0, 'members can read votes';
  -- bear_stats floors each currency at zero
  perform t.as_user(alex);  a_alex := public.create_reply(q3, 'alex answers', false);
  perform t.as_user(maya);  perform public.vote_step(a_alex, -1);
  perform t.as_user(riley); perform public.vote_step(a_alex, -1);
  perform t.reset();
  assert t.fish(alex) = -1, 'the ledger can go negative';
  assert (select fish_total from public.bear_stats where false) is null;
  perform t.as_user(maya);
  assert (select fish_total from public.bear_stats where user_id = alex) = 0, 'but a bear never weighs less than zero';
  perform t.as_user(mallory);
  select count(*) into n from public.votes; assert n = 0, 'an outsider reads no votes';

  ---------------------------------------------------------------- feeding: the pantry and the bear
  perform t.reset();
  declare
    e_fish numeric := t.fish(sam); e_berry numeric := t.berries(sam); e_maya numeric := t.fish(maya);
    pf numeric; pb numeric; fed_f numeric; fed_b numeric; w numeric;
  begin
    assert e_fish > 2 and e_berry >= 1, 'setup: sam has food to feed';
    -- nothing has been fed yet: every bear weighs 0 and the pantry equals what was earned
    perform t.as_user(sam);
    select fish, berries into pf, pb from public.my_pantry(cid);
    assert pf = e_fish and pb = e_berry, 'the pantry holds what was earned';
    select weight_lbs into w from public.my_classes(); assert w = 0, 'weight is 0 until the bear is fed';
    assert (select fish_total from public.bear_stats where user_id = sam) = 0, 'public stats show fed food, not earned';
    -- everyone can only see and spend their own pantry
    perform t.as_user(maya);
    select fish into pf from public.my_pantry(cid);
    assert pf = greatest(0, e_maya), 'my_pantry only returns my own pantry';
    perform t.fails(format($q$select * from public.feed_bear(%L, 'banana')$q$, cid), 'fish, berry or all');
    perform t.fails('update public.enrollments set fish_fed = 999', 'permission denied');
    perform t.as_user(riley);
    perform t.fails(format($q$select * from public.feed_bear(%L, 'all')$q$, cid), 'Only students');
    perform t.as_user(mallory);
    perform t.fails(format($q$select * from public.feed_bear(%L, 'all')$q$, cid), 'not in that class');

    -- feed one fish, one berry, then everything
    perform t.as_user(sam);
    select * into fed_f, fed_b from public.feed_bear(cid, 'fish');  assert fed_f = 1 and fed_b = 0, 'feed 1 fish';
    select * into fed_f, fed_b from public.feed_bear(cid, 'berry'); assert fed_f = 0 and fed_b = 1, 'feed 1 berry';
    select fish, berries into pf, pb from public.my_pantry(cid);
    assert pf = e_fish - 1 and pb = e_berry - 1, 'the pantry shrinks by what was fed';
    select weight_lbs into w from public.my_classes(); assert w = 6, 'weight is fed fish x5 + fed berries x1';
    perform t.as_user(maya);
    assert (select fish_total from public.bear_stats where user_id = sam) = 1, 'classmates see fed totals';
    perform t.as_user(sam);
    select * into fed_f, fed_b from public.feed_bear(cid, 'all');
    assert fed_f = e_fish - 1 and fed_b = e_berry - 1, 'feed all feeds the rest';
    select fish, berries into pf, pb from public.my_pantry(cid); assert pf = 0 and pb = 0, 'the pantry is empty';
    select weight_lbs into w from public.my_classes(); assert w = e_fish * 5 + e_berry, 'the bear now weighs everything earned';
    perform t.fails(format($q$select * from public.feed_bear(%L, 'fish')$q$, cid), 'at least 1 fish');
    perform t.fails(format($q$select * from public.feed_bear(%L, 'berry')$q$, cid), 'at least 1 berry');
    perform t.fails(format($q$select * from public.feed_bear(%L, 'all')$q$, cid), 'pantry is empty');

    -- feeding is permanent: a later downvote shrinks the pantry (floor 0) but never the weight
    perform t.as_user(riley); perform public.vote_step(a_sam2, -1);
    perform t.as_user(sam);
    select fish into pf from public.my_pantry(cid); assert pf = 0, 'a downvote after feeding leaves the pantry at 0';
    select weight_lbs into w from public.my_classes(); assert w = e_fish * 5 + e_berry, 'and the bear keeps its weight';
    -- new earnings first make up the shortfall, so only the second upvote reaches the pantry
    perform t.as_user(maya); perform public.vote_step(a_sam2, 1);
    perform t.as_user(sam);
    select fish into pf from public.my_pantry(cid); assert pf = 0, 'the shortfall is repaid first';
    perform t.as_user(lin); perform public.vote_step(a_sam2, 1);
    perform t.as_user(sam);
    select fish into pf from public.my_pantry(cid); assert pf = 1, 'then new earnings reach the pantry';
  end;
  perform t.reset();

  ---------------------------------------------------------------- owl progression
  perform t.reset();
  declare lvl int; ans int; own uuid; extra uuid;
  begin
    -- lin answered alex's question q2 earlier (a_lin). Answers to other people's questions count.
    perform t.as_user(maya);
    select answers into ans from public.owl_stats where user_id = lin; assert ans = 1, 'owl_stats counts lin''s one answer';
    select count(*) into n from public.owl_stats; assert n = 2, 'owl_stats lists the class''s owls only';
    perform t.as_user(lin);
    select owl_level into lvl from public.my_classes(); assert lvl = 0, 'one answer is still a baby owl';
    perform public.create_reply(q3, 'lin answers sam', false);
    select owl_level into lvl from public.my_classes(); assert lvl = 1, 'two answers level an owl up';
    -- answering your own question does not count
    own := public.create_post(cid, 'question', 'Lin asks', 'body', false, null);
    perform public.create_reply(own, 'lin answers lin', false);
    select answers into ans from public.owl_stats where user_id = lin; assert ans = 2, 'self-answers do not count';
    -- four more answers -> 6 answers -> level 3; the level stops at 9
    perform t.as_user(maya);
    for i in 1..4 loop
      extra := public.create_post(cid, 'question', 'filler ' || i, 'b', false, null);
      perform t.as_user(lin); perform public.create_reply(extra, 'lin answer ' || i, false); perform t.as_user(maya);
    end loop;
    perform t.as_user(lin);
    select owl_level into lvl from public.my_classes(); assert lvl = 3, 'six answers = level 3';
    perform t.reset();
    update public.course_settings set answers_per_owl_level = 1 where course_id = cid;
    perform t.as_user(lin);
    select owl_level into lvl from public.my_classes(); assert lvl = 6, 'the answers-per-level setting is respected';
    perform t.reset();
    update public.course_settings set answers_per_owl_level = 2 where course_id = cid;
    -- deleted answers stop counting
    perform t.as_user(riley); perform public.delete_post(a_lin);
    perform t.as_user(maya);
    select answers into ans from public.owl_stats where user_id = lin; assert ans = 5, 'a deleted answer is no longer counted';
    -- students have level 0 and cannot see other people's rows through owl_stats
    perform t.as_user(maya);
    select owl_level into lvl from public.my_classes(); assert lvl = 0, 'students are never levelled';
    perform t.as_user(mallory);
    select count(*) into n from public.owl_stats; assert n = 0, 'outsiders see no owl stats';
  end;
  perform t.reset();

  -- deleting a thread hides its whole tree but keeps the food
  perform t.reset();
  declare before_fish numeric := t.fish(sam); begin
    perform t.as_user(riley);
    perform public.delete_post(q);
    select count(*) into n from public.posts_public where id in (q, a_sam, a_maya, r1); assert n = 0, 'deleting hides answers and replies too';
    perform t.reset();
    assert t.fish(sam) = before_fish, 'deleting keeps food already earned';
  end;

  raise notice 'all behavior tests passed';
end $$;
rollback;
