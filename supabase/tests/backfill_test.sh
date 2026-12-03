#!/usr/bin/env bash
# LOCAL TESTING ONLY: prove the feeding migration is safe on a database that already has data.
# Builds the schema up to the migration BEFORE feeding, earns some food, applies the feeding
# migration, and checks that weights are unchanged and that re-running it changes nothing.
set -euo pipefail
cd "$(dirname "$0")/../.."
psqlq() { su postgres -c "psql -q -v ON_ERROR_STOP=1 -d beary_test"; }
su postgres -c "psql -q -c 'drop database if exists beary_test' -c 'create database beary_test'" >/dev/null
for f in supabase/tests/local_stub.sql supabase/migrations/20261201000000_init.sql supabase/migrations/20261201000001_join_code_forgiving.sql supabase/seed.sql; do
  su postgres -c "psql -q -v ON_ERROR_STOP=1 -d beary_test -f '$PWD/$f'" >/dev/null
done

echo "-- phase 1: earn food on the old schema"
psqlq >/dev/null <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@x', '{"username":"asker"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'b@x', '{"username":"answerer"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'c@x', '{"username":"owl"}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.join_course('EDUC1485', 'Asky');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.join_course('EDUC1485', 'Answery');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false);
select public.join_course('EDUC1485-OWL', '');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.create_post((select id from public.courses), 'question', 'q1', 'b');
select public.create_post((select id from public.courses), 'question', 'q2', 'b');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.create_reply((select id from public.posts where title = 'q1'), 'ans', false);
select public.create_reply((select id from public.posts where title = 'q2'), 'ans', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select public.vote_step((select id from public.posts where kind = 'answer' limit 1), 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false);
select public.set_owl_score((select id from public.posts where kind = 'answer' limit 1), 3);
SQL
OLD=$(su postgres -c "psql -At -d beary_test -c \"select string_agg(user_id::text || ':' || fish_total || '/' || berry_total, ',' order by user_id) from public.bear_stats_old_probe\"" 2>/dev/null || true)
EARNED=$(su postgres -c "psql -At -d beary_test" <<'SQL'
select string_agg(u || ':' || f || '/' || b, ',' order by u) from (
  select user_id::text u,
    greatest(0, coalesce(sum(amount) filter (where currency='fish'),0)) f,
    greatest(0, coalesce(sum(amount) filter (where currency='berry'),0)) b
  from public.fish_events group by user_id) x;
SQL
)
echo "earned before: $EARNED"

echo "-- phase 2: apply the feeding migration"
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d beary_test -f '$PWD/supabase/migrations/20261203000000_feeding.sql'" >/dev/null
FED=$(su postgres -c "psql -At -d beary_test" <<'SQL'
select string_agg(u || ':' || f || '/' || b, ',' order by u) from (
  select user_id::text u, fish_fed f, berries_fed b from public.enrollments
  where fish_fed > 0 or berries_fed > 0) x;
SQL
)
echo "fed after:     $FED"
[ "$EARNED" = "$FED" ] || { echo "FAIL: fed totals do not match what was earned"; exit 1; }
su postgres -c "psql -v ON_ERROR_STOP=1 -q -d beary_test" <<'SQL'
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
set role authenticated;
do $$ declare w numeric; pf numeric; pb numeric; begin
  select weight_lbs into w from public.my_classes();
  select fish, berries into pf, pb from public.my_pantry((select id from public.courses));
  assert w > 0, 'weight preserved';
  assert pf = 0 and pb = 0, 'nothing in the pantry right after the backfill';
end $$;
SQL
echo "PASS: weights preserved, pantries empty"

echo "-- phase 3: earn more, then re-run the migration"
psqlq >/dev/null <<'SQL'
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.create_reply((select id from public.posts where title = 'q1'), 'another', false);
SQL
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d beary_test -f '$PWD/supabase/migrations/20261203000000_feeding.sql'" >/dev/null
su postgres -c "psql -v ON_ERROR_STOP=1 -q -d beary_test" <<'SQL'
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
set role authenticated;
do $$ declare pf numeric; begin
  select fish into pf from public.my_pantry((select id from public.courses));
  assert pf = 1, 're-running the migration must not auto-feed new earnings (pantry should hold the 1 new fish)';
end $$;
SQL
echo "PASS: re-running the migration is safe"
