# CLAUDE.md — Ask the Beary Best

Everything needed to build this. A human-readable summary is in `DESIGN.md`. If the two disagree, this file is authoritative; update both.

## What we're building

Ed Stem–style Q&A board where students are incentivized to answer each other. Each student has a bear; answering and upvotes earn **fish**, asking earns **berries**; bear weight is derived from them. TAs/professors are **owls**. This is a **proof of concept and studying aid** — keep it simple, do not over-engineer, nothing affects grades.

## Stack

- Vite + React + TypeScript (strict), React Router, TanStack Query, Tailwind CSS
- Supabase: Postgres, Auth (email/password), Row Level Security, optional Realtime
- `@supabase/supabase-js`; Vitest for unit tests
- Package manager: npm
- Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` in `.env.local` (never commit; provide `.env.example`). Never use the service_role key in client code.

## Commands (once scaffolded)

```
npm run dev        # vite dev server
npm run build      # tsc -b && vite build
npm run test       # vitest
npm run lint
npx supabase db push   # apply migrations (requires linked project)
```

## Repo layout

```
src/
  lib/supabase.ts        # client singleton
  lib/bear.ts            # pure functions: computeWeight, bearTier (unit tested)
  lib/types.ts           # DB row types
  features/auth/         # sign in/up, join-course
  features/feed/         # question list, ask form
  features/post/         # question page, answers, vote buttons
  features/profile/      # bear display, stats
  features/owl/          # events admin, score control
  components/            # shared UI
  assets/bears/          # bear-0.png … bear-9.png (static art per tier, transparent)
supabase/migrations/     # SQL migrations (source of truth for schema)
supabase/seed.sql        # demo class, users, posts
```

## Multiple classes (planned; schema already supports it)

A user can be in many courses and has **one bear per course**, each with its own weight, tier, fish/berry totals and name. Everything that scores is keyed by `(user_id, course_id)`: the ledger (`fish_events.course_id`), `bear_stats`, `enrollments` (role and `bear_name`), and per-course `course_settings`/`events`. Never compute or display weight across courses. A user may be a student in one class and an owl in another, so role always comes from `enrollments`, never from `profiles`.

**Built (demo):** the home screen at `/` lists every class the viewer is in, even if just one (course name, their bear and weight in that class, unanswered-question count, an owl marker where they're an owl), plus a "Join a class" form (code + bear name; owl codes make you an owl). Selecting a class opens `/c/:courseId`; you can only open classes you're in. Profiles are per class (`/c/:courseId/u/:userId`). In the demo, `World = { people, courses, classes: Record<courseId, State> }` (`src/lib/types.ts`); each class `State` has its own roster (`User` = membership with per-class `role` and `bearName`), posts, votes, events, ledger and settings, so `lib/rules.ts` and `lib/selectors.ts` work on one class at a time. `src/store/WorldProvider.tsx` holds everything and the viewer ("Viewing as" switcher stands in for auth); `src/store/CourseProvider.tsx` scopes `useStore()` to one class and the viewer's membership in it.

## Domain rules (authoritative)

Constants live in `course_settings` (per course), with these defaults:

| Setting | Default |
|---|---|
| `lbs_per_fish` | 5 |
| `lbs_per_berry` | 1 |
| `berries_per_question` | 1 |
| `berries_per_question_upvote` | 1 |
| `fish_per_answer` | 1 |
| `fish_per_answer_upvote` | 1 |
| `bear_tier_thresholds_lbs` | `{20,40,70,100,150,200,300,450,600}` (10 tiers, 0 = Hungry Cub … 9 = Fat Bear Champion; names in `src/lib/bear.ts`) |

**Post types**
- `question`: replies are `answer`s. Earns food (below); can be owl-scored.
- `post` (general discussion): replies are `comment`s. Earns **no** food (posts, comments or votes), so chat can't be farmed. Votes still sort the feed.
- `announcement`: **owl-only** to create, never anonymous, created pinned, **no replies, no votes**.
- A reply's kind is derived from its parent, never chosen by the client (trigger/RLS): under a `question` → `answer`; under a `post` → `comment`; under an `answer` or `comment` → `reply`. Threads are **one level deep**: replies take no further replies (the UI attaches a reply-to-a-reply to the same answer/comment). `reply`s earn **no** food and take **no** votes.
- **Answering your own question earns no fish** (no free food), though it's allowed. Owls can still score it.
- **Owl scoring:** an owl cannot score another owl's (TA/professor) answer; enforce in the `owl_score` trigger/RLS by checking the answer author's role in `enrollments`. The UI shows "Owl answers aren't scored" to owls instead of the score control.
- **Revising:** authors can edit the body (and title, for top-level threads) of their own top-level post; set `edited_at`, and show "edited". Only the author may edit (owls edit only their own, like anyone). Answers/comments/replies are not editable yet.
- Deleting a post soft-deletes all its descendants (answers, then their replies).
- Any top-level thread can be pinned by an owl. Pinned threads sort first.
- **Sections** (like Ed categories): owls create, rename and delete per-class sections (unique names, case-insensitive). Questions, posts and announcements can optionally be tagged with one section: by the author when composing, and afterwards by the author or any owl. Deleting a section keeps its threads and just clears the tag. Sections only tag top-level threads.
- Per-kind food rewards are expected to be tuned later, keep them in `course_settings`.

**Earning**
- Post a question → asker +`berries_per_question` berries.
- Upvote on a question → asker +`berries_per_question_upvote` berries; downvote → negative of that.
- Post an answer → answerer +`fish_per_answer` fish.
- Upvote on an answer → answerer +`fish_per_answer_upvote` fish; downvote → negative.
- Owl sets `owl_score` (integer 0–5) on an answer → answerer gets `(new − old)` fish (old = 0 if unset). Re-scoring writes only the delta.
- Deleting a post (owl) reverses nothing automatically in the prototype; just soft-delete (`deleted_at`) and hide it. Note this as a known simplification.

**Voting**
- One vote per (post, voter). A voter's own vote is −1, 0 or +1 and changes **one step at a time**: ▲ always adds 1 to the score and ▼ always subtracts 1, so nobody can contribute more than +1 or less than −1, and +1 → −1 takes two clicks (▲ is disabled once you've upvoted; ▼ undoes it). Score is the sum over all voters, so it grows with the number of different voters. In the DB `votes.value` is ±1 and row absence is 0; make the only write path an RPC like `vote_step(post_id, direction)` that rejects any move that isn't exactly one step, and revoke direct writes to `votes`. Each change writes a compensating ledger row.
- No voting on your own post, and none on announcements (enforced by RLS/check). A question's author vote is **not** stored; the UI displays question score as `1 + sum(votes)` to represent the implicit self-upvote (other kinds show `sum(votes)`).
- Votes on `post`/`comment` are stored (for sorting) but write **no** ledger rows; only `question`/`answer` votes earn food. No votes on `announcement` or `reply`.
- Owls may vote like students.

**Multipliers (events)**
- `events(course_id, name, multiplier, starts_at, ends_at)`, created by owls. Multiplier applies to **fish and berries** earned while active.
- Multiplier is determined at the time the ledger row is created (vote time, scoring time, post time). Compensating rows for reversed votes reuse the multiplier stored on the original row for that (post, voter) so reversals net to zero.
- If events overlap, use the highest multiplier (not the product).

**Totals and weight**
- `fish_total = max(0, sum(fish amounts))`, `berry_total = max(0, sum(berry amounts))`, per (user, course).
- `weight = fish_total * lbs_per_fish + berry_total * lbs_per_berry`.
- Amounts are `numeric` (fractional values allowed for multipliers like 1.5).
- Bear tier = number of thresholds ≤ weight.

**Anonymity**
- `posts.anonymous = true` hides the author from students. Enforce in the database, not just the UI: clients read posts through the `posts_public` view, which returns `author_id` / author name as NULL unless the viewer is the author or an owl. Do not grant `select` on the base `posts` table to students.
- Anonymous posts still earn food. They are excluded from the public profile counts (questions asked / answers given); owls see everything.

## Schema (write as migrations; this is the intended shape)

```sql
create type user_role as enum ('student', 'owl');
create type post_kind as enum ('question', 'answer', 'post', 'comment', 'reply', 'announcement');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null unique,        -- students join with this
  owl_join_code text not null unique,    -- owls join with this
  created_at timestamptz not null default now()
);

create table course_settings (
  course_id uuid primary key references courses on delete cascade,
  lbs_per_fish numeric not null default 5,
  lbs_per_berry numeric not null default 1,
  berries_per_question numeric not null default 1,
  berries_per_question_upvote numeric not null default 1,
  fish_per_answer numeric not null default 1,
  fish_per_answer_upvote numeric not null default 1,
  bear_tier_thresholds_lbs int[] not null default '{20,40,70,100,150,200,300,450,600}'
);

create table enrollments (
  user_id uuid references profiles on delete cascade,
  course_id uuid references courses on delete cascade,
  role user_role not null default 'student',   -- role is per course (student here, owl there)
  bear_name text not null default 'Bear',      -- each class has its own bear
  primary key (user_id, course_id)
);

create table sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses on delete cascade,
  name text not null
);
create unique index on sections (course_id, lower(name));

create table posts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses on delete cascade,
  author_id uuid not null references profiles,
  kind post_kind not null,
  parent_id uuid references posts on delete cascade,  -- answers/comments point at their thread
  title text,                                          -- top-level kinds (question/post/announcement)
  body text not null,
  anonymous boolean not null default false,
  pinned boolean not null default false,
  section_id uuid references sections on delete set null,  -- top-level threads only; author or owl may change
  owl_score smallint check (owl_score between 0 and 5),  -- answers only
  deleted_at timestamptz,
  edited_at timestamptz,                                -- set when the author revises title/body
  created_at timestamptz not null default now(),
  check ((kind in ('question','post','announcement') and parent_id is null and title is not null)
      or (kind in ('answer','comment','reply') and parent_id is not null))
);

create table votes (
  post_id uuid references posts on delete cascade,
  voter_id uuid references profiles on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, voter_id)
);

create table events (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses on delete cascade,
  name text not null,
  multiplier numeric not null check (multiplier >= 1),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at)
);

create type currency as enum ('fish', 'berry');

create table fish_events (          -- append-only ledger; never update/delete
  id bigint generated always as identity primary key,
  course_id uuid not null references courses,
  user_id uuid not null references profiles,   -- who receives the food
  currency currency not null,
  source text not null,   -- 'post_question' | 'post_answer' | 'vote' | 'owl_score'
  amount numeric not null,                      -- already includes multiplier
  multiplier numeric not null default 1,
  post_id uuid references posts,
  voter_id uuid references profiles,            -- for source = 'vote'
  created_at timestamptz not null default now()
);
create index on fish_events (course_id, user_id);
```

**Views** (read via these)
- `posts_public`: posts joined with author display name, author masked per the anonymity rule, plus `score` (question: `1 + sum(votes)`; answer: `sum(votes)`), excluding `deleted_at is not null`.
- `bear_stats(user_id, course_id, fish_total, berry_total, weight_lbs, tier, questions_asked, answers_given)`: computed from `fish_events`, `course_settings` and non-anonymous, non-deleted posts. Owls get unmasked counts through an owl-only variant or a parameter-free `security_invoker` view plus RLS; keep it simple.

**Triggers** (security definer functions, `set search_path = ''`)
- `after insert on posts`: if question → ledger `berry` row (`post_question`); if answer → ledger `fish` row (`post_answer`); other kinds write nothing. Look up the active multiplier at `now()`.
- `after insert/update/delete on votes`: compute the delta (insert: `value`; update: `new − old`; delete: `−old`), pick the currency from the post kind, write one ledger row to the post author with `source='vote'`, `voter_id`, `post_id`. For updates and deletes use the stored multiplier from the latest prior row for that (post, voter); for inserts use the current active multiplier.
- `after update of owl_score on posts`: only owls may change it (enforce in RLS/trigger); write a `fish` ledger row for `(new − coalesce(old,0))`.
- `before insert on enrollments` / RPC `join_course(code)`: validates the join code; owl code → role `owl`, student code → `student`. Clients cannot insert enrollments directly.

**RLS summary**
- Users read/write only their own `profiles` row; display names are readable by classmates.
- Content (`posts_public`, `votes` aggregates, `events`, `bear_stats`) is readable only by enrolled members of that course.
- Students insert posts as themselves, in courses they're enrolled in, but only kinds `question`, `post`, `answer`, `comment`, `reply`; `announcement` inserts are owl-only. Authors may update only `title`/`body` (and `edited_at`) on their own posts. Deletion is owl-only in the prototype.
- Votes: insert/update/delete only your own vote, not on your own post.
- `fish_events` is read-only for clients (select only by course members); writes only via triggers.
- `owl_score`, `pinned`, `deleted_at`, `events` and `sections` writes: owls only. `posts.section_id` may be set by the post's author or an owl (and must belong to the same course).
- Sections are readable by members of their course.

## UI notes

- Routes: `/login`, `/` (home: my classes + join form), `/c/:courseId` (Feed, split view), `/c/:courseId/new`, `/c/:courseId/p/:postId`, `/c/:courseId/leaderboard`, `/c/:courseId/u/:userId` (profile), `/c/:courseId/owl` (owl-only events and sections panel).
- **Class tab bar:** `Feed` | `Leaderboard` | a head icon (my profile, aria-label "My profile"), plus, for owls only, a gear icon (aria-label "Owl panel") after them. Feed stays active on the list, a selected post and the composer. The first tab was previously called "Board"; always call it **Feed** in the UI.
- **The Feed is a split view like Ed** (`src/pages/BoardLayout.tsx`): on the left a scrollable post list with search, type tabs (All / Questions / Posts / Announcements), a section filter, sort (newest/top), an "Unanswered" toggle and Clear; on the right the selected post (`/c/:courseId/p/:postId`), the composer (`/c/:courseId/new`) or, with nothing selected, a welcome pane with the viewer's bear. Pinned first; list rows show kind and section badges, title, snippet, author/time, score and answer count; the selected row is highlighted. Filters persist while moving between posts. On phones only one pane shows at a time (list, then post with a "← Back to posts" link). The composer has a type picker (Announcement only for owls), an optional section, and an anonymous checkbox (hidden for announcements); submitting opens the new post. Announcements are highlighted and have no vote buttons.
- **Leaderboard** (`src/pages/LeaderboardPage.tsx`, `leaderboard()` in `src/lib/selectors.ts`): per-class table of every **student** (owls have no bears, so they aren't listed) with rank, student name, bear name (with a small bear image for their tier) and bear weight, heaviest first; ties share a rank (1, 2, 2, 4) and break by name; all-time weight only; the viewer's row is highlighted with a "You" tag; names link to that student's profile. Everyone's weight is shown, including for students who post anonymously (anonymity only hides authorship of posts). In Supabase, read it from `bear_stats` joined with `enrollments` (student role, `bear_name`) and `profiles.display_name`, readable by course members.
- Owl panel also manages **Sections** (add, rename, delete with thread counts).
- Thread page: questions list answers sorted by score then owl score, with an owl-only score selector (0–5 fish icons, hidden for owl-written answers); general posts list comments; announcements have no replies. Each answer/comment has a **Reply** link that opens an inline form and shows replies nested underneath. Vote arrows disabled on own posts; owls get pin and delete.
- **Reply-box copy depends on who's looking:** a student on someone else's question sees "Help a classmate and feed your bear"; an owl sees "Help a student" (owls have no bear); the author of the question sees "Revise or answer your question" (general post: "Revise or add to your post") with a "Revise question" button that edits it in place. Use "classmates"/"feed a bear" wording only for students and "students" for owls everywhere (composer hints, "Unanswered" label). Copy lives in `src/lib/postKinds.ts`.
- **Header:** a home icon next to the "Ask the Beary Best" title is the link to the home screen (all my classes) from everywhere; there is no separate "My classes" button.
- Profile: bear image for the tier (`assets/bears/bear-{tier}.png`), bear name, weight, fish and berry totals, questions asked / answers given.
- Show an active-event banner on the Feed ("2× fish until Fri 11:59pm").
- Keep styling plain and friendly. Bear art is the 10 provided PNG sprites (skinniest to fattest).

## Testing and verification

- Unit tests for `lib/bear.ts` (weight, tiers, floor at 0).
- SQL behavior tests (in `supabase/tests/` or documented manual script) covering: question/answer food, vote change/retract nets to zero, self-vote rejected, overlapping events pick the max, owl re-score writes a delta, anonymity masking for students vs owls.
- After UI work, run the dev server and click through the golden path (join → ask → answer from a second account → upvote → check weight) before reporting done.

## Out of scope (do not build unless asked)

Gemini grading, inactivity decay and scheduled jobs, rich text/LaTeX, owl progression, class zoo/leaderboard visuals, friend visits and quizzes, additional food types, SSO/LTI, `@brown.edu` allowlist (a signup trigger toggle may be added later).

## Current status

Baseline UI is done and runs on **in-memory demo data** (no Supabase yet): three demo classes, post types, replies, sections, the Ed-style split Feed, a per-class leaderboard, one-step voting and the home screen. `src/lib/rules.ts` implements the earning rules as pure functions (mirrors the future DB triggers, unit-tested), `src/store/WorldProvider.tsx` and `CourseProvider.tsx` are the swappable data layer, and a "Viewing as" switcher in the header stands in for auth. Login/join, Supabase migrations and the TanStack Query data layer are still to do (milestone 2 onward).

## Milestones

1. Scaffold (Vite/TS/Tailwind/Router/Query), Supabase client, `.env.example`
2. Migrations: tables, RLS, `join_course` RPC, auth + join flow
3. Posts, answers, voting UI and `posts_public`
4. Ledger triggers, `bear_stats`, profile page with tiers
5. Owl tools: score, pin/delete, events and banner
6. Seed data, tests, README with Supabase setup steps
7. Home screen with all my classes, one bear per class, join-another-class flow (demo version done; backs onto Supabase `enrollments` later)

## Working agreements

- Prefer small, reviewable commits; do not create PRs unless asked.
- Keep game constants in `course_settings`, never hardcoded in the UI.
- Business rules go in the database (triggers/RLS), not only in the client.
- Ask before adding dependencies beyond the stack above.
