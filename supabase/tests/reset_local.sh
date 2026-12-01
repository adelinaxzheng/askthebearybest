#!/usr/bin/env bash
# LOCAL TESTING ONLY: rebuild a scratch Postgres database from the stub, migration and seed.
# Usage: supabase/tests/reset_local.sh   (needs a local postgres and permission to `su postgres`)
set -euo pipefail
cd "$(dirname "$0")/../.."
su postgres -c "psql -q -c 'drop database if exists beary_test' -c 'create database beary_test'" >/dev/null
for f in supabase/tests/local_stub.sql supabase/migrations/*.sql supabase/seed.sql; do
  su postgres -c "psql -q -v ON_ERROR_STOP=1 -d beary_test -f '$PWD/$f'"
done
echo "database beary_test ready"
