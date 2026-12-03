# Ask the Beary Best

An Ed Stem–style Q&A board where students feed their bear by answering each other's questions. See `DESIGN.md` (overview) and `CLAUDE.md` (full build spec).

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm run test
npm run build
```

With no Supabase keys the app runs on in-memory sample data (use the **Viewing as** menu). With keys it uses real accounts and data.

## Set up Supabase (once)

1. Create a project at supabase.com.
2. **Authentication → Providers → Email:** turn **off** "Confirm email". (People sign up with a username and password; no emails are sent.)
3. **SQL Editor:** paste and run each file in `supabase/migrations/` in order (`init`, `join_code_forgiving`, `feeding`, `owl_levels`, `post_berry_optional_body`), then `supabase/seed.sql`. Optional: `supabase/seed_demo_students.sql` adds three placeholder students with bears of different sizes. This creates the tables, access rules, game logic and the demo class **EDUC 1485** (student code `EDUC1485`, owl code `EDUC1485-OWL`; case, spaces and hyphens are ignored, so `EDUC-1485` works too; change the owl code before sharing widely).
4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key (**Project Settings → API**).

The SQL is covered by tests that run on a local Postgres: `supabase/tests/run_tests.sh` (and `backfill_test.sh` for the feeding upgrade).

## Deploy (Vercel)

Import the GitHub repo in Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables, and deploy. `vercel.json` handles page links on refresh.
