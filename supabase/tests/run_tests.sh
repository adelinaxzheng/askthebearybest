#!/usr/bin/env bash
# LOCAL TESTING ONLY: rebuild the scratch database and run the behavior tests.
set -euo pipefail
cd "$(dirname "$0")/../.."
supabase/tests/reset_local.sh
su postgres -c "psql -v ON_ERROR_STOP=1 -d beary_test -f '$PWD/supabase/tests/behavior.sql'" 2>&1 | grep -v '^$' | tail -15
