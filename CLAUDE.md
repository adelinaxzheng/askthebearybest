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

## Commands

```
npm run dev        # vite dev server (uses .env.local; unset the two VITE_ vars for demo mode)
npm run build      # tsc -b && vite build
npm run test       # vitest (rules, selectors, auth helpers, data mapping)
npm run lint
supabase/tests/run_tests.sh      # rebuild a scratch local Postgres and run the SQL behavior tests
supabase/tests/backfill_test.sh  # prove the feeding migration is safe on a database that already has data
```

Applying the database: paste each file in `supabase/migrations/` in filename order (init, join-code, feeding, owl-levels, post-berry-optional-body), then `supabase/seed.sql`, into the Supabase SQL Editor. Optional demo data: `supabase/seed_demo_students.sql` (three placeholder students at different weights; needs the feeding migration). The owner applies SQL by hand (the app only has the publishable key), so every schema change must be a NEW numbered migration file that is safe to run on the live database; tell the owner which file to run.

## Repo layout

```
src/
  lib/rules.ts           # earning/voting/etc. rules as pure functions (demo mode; mirrors the SQL), unit tested
  lib/selectors.ts       # derived data: scores, stats, leaderboard
  lib/bear.ts            # weight, tiers, multipliers, pantry, owl levels and names
  lib/auth.ts            # username/password rules and the derived email
  lib/supabase.ts        # client (null when env keys are missing -> demo mode)
  lib/supabaseData.ts    # load a class from Supabase and map rows to State
  lib/seed.ts            # demo-mode sample data
  lib/postKinds.ts       # kind labels and audience-specific UI copy
  store/                 # Auth/Directory/Course contexts; Supabase and Demo providers
  components/            # Layout (header, tabs, route guards), BearImage, VoteButtons, ...
  pages/                 # Login, Home, BoardLayout (split Feed), PostPage, NewPostPage, Leaderboard, Profile, Owl
  assets/bears/          # bear-0.png … bear-9.png (static art per tier, transparent)
  assets/owls/           # owl-0.png … owl-9.png (one per owl level; icon fallback if one is missing) + the source sheet
supabase/migrations/     # the schema, access rules and game logic (authoritative)
supabase/seed.sql        # the EDUC 1485 demo class and its sections
supabase/tests/          # local Postgres stub + behavior tests (never run on Supabase)
vercel.json              # SPA rewrite for hosting on Vercel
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
| `berries_per_post` | 1 |
| `fish_per_answer` | 1 |
| `fish_per_answer_upvote` | 1 |
| `bear_tier_thresholds_lbs` | `{20,40,70,100,150,200,300,450,600}` (10 tiers, 0 = Hungry Cub … 9 = Fat Bear Champion; names in `src/lib/bear.ts`) |

**Post types**
- `question`: replies are `answer`s. Earns food (below); can be owl-scored.
- `post` (general discussion): replies are `comment`s. Starting one earns **1 berry** (`berries_per_post`, same multiplier rules as a question); its comments and votes earn nothing. Votes still sort the feed. (A berry per post can be farmed by posting a lot; if that happens, add a daily cap.)
- **A title is all a top-level post needs.** The body (details) is optional for questions, general posts and announcements; it is stored as an empty string. An author may also empty it when revising. Answers, comments and replies still need text.
- `announcement`: **owl-only** to create, never anonymous, created pinned, **no replies, no votes**.
- A reply's kind is derived from its parent, never chosen by the client (trigger/RLS): under a `question` → `answer`; under a `post` → `comment`; under an `answer` or `comment` → `reply`. Threads are **one level deep**: replies take no further replies (the UI attaches a reply-to-a-reply to the same answer/comment). `reply`s earn **no** food and take **no** votes.
- **Answering your own question earns no fish** (no free food), though it's allowed. Owls can still score it.
- **Owl scoring:** an owl cannot score another owl's (TA/professor) answer; enforce in the `owl_score` trigger/RLS by checking the answer author's role in `enrollments`. The UI shows "Owl answers aren't scored" to owls instead of the score control.
- **Revising:** authors can edit the body (and title, for top-level threads) of their own top-level post; set `edited_at`, and show "edited". Only the author may edit (owls edit only their own, like anyone). Answers/comments/replies are not editable yet.
- Deleting a post soft-deletes all its descendants (answers, then their replies).
- Any top-level thread can be pinned by an owl. Pinned threads sort first.
- **Sections** (like Ed categories): owls create, rename and delete per-class sections (unique names, case-insensitive). Questions, posts and announcements can optionally be tagged with one section: by the author when composing, and afterwards by the author or any owl. Deleting a section keeps its threads and just clears the tag. Sections only tag top-level threads.
- Per-kind food rewards are expected to be tuned later, keep them in `course_settings`.

**Earning** (all of this fills the pantry; see Feeding below)
- Post a question → asker +`berries_per_question` berries. Post a general post → +`berries_per_post` berries. (Announcements earn nothing.)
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

**Feeding: the pantry and the bear** (students only; owls have no bears)
- Food earned (everything under "Earning") goes into a private **pantry**: `pantry = max(0, earned − fed)` per currency, where `earned` is the ledger sum and `fed` is `enrollments.fish_fed` / `berries_fed`.
- A student's **weight is what they have FED**, not what they've earned: `weight = fish_fed * lbs_per_fish + berries_fed * lbs_per_berry`. Bear tier = number of thresholds ≤ weight. The leaderboard and everyone else's view use fed weight.
- Feeding happens on the student's own Profile page: **Feed 1 fish**, **Feed 1 berry** (each needs a whole one in the pantry) and **Feed all** (everything, fractions included). Database function `feed_bear(course, 'fish'|'berry'|'all')`; it locks the enrollment row so double clicks can't spend food twice. Feeding is **permanent**: a later downvote shrinks the pantry (floor 0, new earnings first repay the shortfall) but never the weight.
- The pantry is **private**: `bear_stats` (readable by the class) exposes only fed totals (columns still named `fish_total`/`berry_total`), and a student reads their own pantry with `my_pantry(course)`. This also decouples weight changes from posting time, which helps anonymity.
- When the feeding migration was first applied, everything already earned was counted as fed so no weight changed.
- Amounts are `numeric` (fractional values allowed for multipliers like 1.5).
- Animation (front-end only, no library; Web Animations API in `src/components/BearCard.tsx`): the pantry drops at once, up to ten fish/berry icons fly in an arc from the pantry counters to the bear's mouth (staggered), the bear chomps, the weight counts up as the food lands, and the bear pops when it reaches a new tier. `prefers-reduced-motion` skips the flying and the bounce.
- A count of unfed food shows on the profile tab (head icon) and on each class card on the home screen.
- **"+N berries / +N fish" pop** (`src/components/FoodPop.tsx`, hosted in `CourseShell`): after you start a question or general post (berries) or answer someone else's question (fish), a small chip floats up and fades. A page calls `announce(earnedForPosting(...))` just before posting; the host then shows the smaller of the expected amount (settings x active event multiplier) and what the pantry actually gained, so it never claims food the server didn't give (nothing shows for comments, replies, answering your own question, or when the database hasn't been upgraded). Feeding and other pantry changes don't trigger it. Reduced motion: a plain fade.

**Owl progression** (TAs and professors)
- Owls level up through ten owls, from Baby Owl to Wise Old Owl (names in `OWL_NAMES`, `src/lib/bear.ts`; pictures `src/assets/owls/owl-0.png` … `owl-9.png`, a plain owl icon stands in until a level's picture exists).
- Every `answers_per_owl_level` (default **2**, a `course_settings` column) **answers to other people's questions** is one level, capped at level 9. Answers to one's own questions and deleted answers don't count (counted in `owl_answer_count`, exposed to the class through the `owl_stats` view; `my_classes()` returns `owl_level`). Anonymous answers count.
- Shown on the owl's profile (picture, "Level N · name", progress bar and "N more answers to level up") and on their home-screen class card.

**Anonymity**
- `posts.anonymous = true` hides the author from students. Enforce in the database, not just the UI: clients read posts through the `posts_public` view, which returns `author_id` / author name as NULL unless the viewer is the author or an owl. Do not grant `select` on the base `posts` table to students.
- Anonymous posts still earn food. They are excluded from the public profile counts (questions asked / answers given); owls see everything.

## Accounts and login

- **Username + password only.** Supabase Auth needs an email, so the app derives a private, never-emailed one from the username (`<username>@askthebeary.example.com`, see `src/lib/auth.ts`) and passes `username` and `display_name` as sign-up metadata; a trigger on `auth.users` creates the `profiles` row. Usernames: 3 to 20 of `a-z 0-9 _`, unique case-insensitively (checked with the anon-callable `username_available` function before sign-up). Passwords: 6+ characters. **No password reset** (there is no real email). The Supabase setting **Authentication, Providers, Email, "Confirm email" must be OFF**, otherwise sign-up never yields a session.
- Display name is what classmates see (posts, leaderboard). The username is only for signing in.
- After signing in, the home screen lists the user's classes and has the "Join a class" form (`join_course(code, bear_name)`). The demo class is **EDUC 1485**: students join with `EDUC1485`, TAs/professors with `EDUC1485-OWL` (change the owl code in `supabase/seed.sql` or with an `update` before sharing widely: it grants moderator powers).
- Classes are seeded with SQL for now; there is no in-app "create class".
- **Two data modes** (`src/lib/supabase.ts`): with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set, the app uses real accounts and Supabase (`src/store/SupabaseProvider.tsx`, `SupabaseCourseProvider.tsx`, `src/lib/supabaseData.ts`); without them it runs the in-memory sample-data demo with a "Viewing as" switcher (`WorldProvider.tsx`, `DemoCourseProvider.tsx`). The claude.ai artifact preview is always the demo (its sandbox can't reach other hosts). Both modes feed the same `Store` shape, so pages are mode-agnostic.

## Database (authoritative: the files in `supabase/migrations/`, applied in order)

Do not duplicate the SQL here; read the migration. Tested by `supabase/tests/behavior.sql` against a local Postgres (`supabase/tests/run_tests.sh`; the stub in `local_stub.sql` imitates Supabase's `auth` schema and default grants). Run those tests after any change to the SQL, and add a test for every new rule.

- Tables: `profiles`, `courses` (with `join_code` and `owl_join_code`), `course_settings`, `enrollments` (per class role and `bear_name`), `sections`, `posts` (all kinds, `section_id`, `owl_score`, soft delete), `votes` (carries `course_id`), `events`, `fish_events` (append-only ledger).
- **Clients only read.** RLS lets class members read their class's rows; `posts` and `fish_events` have no client access at all. Clients read posts through `posts_public` (hides an anonymous post's author from everyone but the author and owls) and totals through `bear_stats` (per-user fish/berry totals, floored at 0). The ledger is unreadable because it would reveal who wrote an anonymous question. Join codes are never readable (`courses` is column-granted to `id, name, created_at`).
- **Every write is a `SECURITY DEFINER` function** (all with `set search_path = ''`), and direct table writes are revoked: `join_course` (code matching ignores case, spaces and hyphens: `EDUC-1485` = `educ 1485` = `EDUC1485`), `create_post`, `create_reply`, `edit_post`, `set_post_section`, `vote_step`, `set_owl_score`, `toggle_pin`, `delete_post`, `add_section`, `rename_section`, `delete_section`, `add_event`, `remove_event`, plus the reads `my_classes()` (home screen) and `username_available`. They enforce every rule in "Domain rules" above and write the ledger themselves. Errors are plain messages that the UI shows in a dismissible banner.
- **Deploys can run ahead of the SQL.** Vercel redeploys on every push, but the owner applies migrations by hand, so the client must keep working when a newer migration is missing: `my_pantry` and `owl_stats` are loaded as optional (`loadClass`), and without them feeding is hidden (`state.feeding = false`, weight then follows earned food) and owl levels read 0. Never let a new client feature hard-fail on an unapplied migration.
- The client builds its `State` from these reads (`buildClassState`), turning `bear_stats` (fed food) into `State.fed` and rebuilding only the viewer's own earnings (fed + pantry) as one aggregate ledger entry per currency, so selectors and pages work unchanged. The class refetches after each action and every 10 seconds.

## UI notes

- Routes: `/login` (sign in / create account), `/` (home: my classes + join form), `/c/:courseId` (Feed, split view), `/c/:courseId/new`, `/c/:courseId/p/:postId`, `/c/:courseId/leaderboard`, `/c/:courseId/u/:userId` (profile), `/c/:courseId/owl` (owl-only events and sections panel).
- **Class tab bar:** `Feed` | `Leaderboard` | a head icon (my profile, aria-label "My profile"), plus, for owls only, a gear icon (aria-label "Owl panel") after them. Feed stays active on the list, a selected post and the composer. The first tab was previously called "Board"; always call it **Feed** in the UI.
- **The Feed is a split view like Ed** (`src/pages/BoardLayout.tsx`): on the left a scrollable post list with search, type tabs (All / Questions / Posts / Announcements), a section filter, sort (newest/top), an "Unanswered" toggle and Clear; on the right the selected post (`/c/:courseId/p/:postId`), the composer (`/c/:courseId/new`) or, with nothing selected, a welcome pane with the viewer's bear. Pinned first; list rows show kind and section badges, title, snippet, author/time, score and answer count; the selected row is highlighted. Filters persist while moving between posts. On phones only one pane shows at a time (list, then post with a "← Back to posts" link). The composer has a type picker (Announcement only for owls), an optional section, a required title, an **optional** body and an anonymous checkbox (hidden for announcements); the submit button just says "Post"; submitting opens the new post. Announcements are highlighted and have no vote buttons.
- **Leaderboard** (`src/pages/LeaderboardPage.tsx`, `leaderboard()` in `src/lib/selectors.ts`): per-class table of every **student** (owls have no bears, so they aren't listed) with rank, student name, bear name (with a small bear image for their tier) and bear weight, heaviest first; ties share a rank (1, 2, 2, 4) and break by name; all-time weight only; the viewer's row is highlighted with a "You" tag; names link to that student's profile. Everyone's weight is shown, including for students who post anonymously (anonymity only hides authorship of posts). In Supabase, read it from `bear_stats` joined with `enrollments` (student role, `bear_name`) and `profiles.display_name`, readable by course members.
- Owl panel also manages **Sections** (add, rename, delete with thread counts).
- Thread page: questions list answers sorted by score then owl score, with an owl-only score selector (0–5 fish icons, hidden for owl-written answers); general posts list comments; announcements have no replies. Each answer/comment has a **Reply** link that opens an inline form and shows replies nested underneath. Vote arrows disabled on own posts; owls get pin and delete.
- **Reply-box copy depends on who's looking:** a student on someone else's question sees "Help a classmate and feed your bear"; an owl sees "Help a student" (owls have no bear); the author of the question sees "Answer your own question" (placeholder "Add your own answer", no helper text) (general post: "Add to your post") with a "Revise question" button that edits it in place. Use "classmates"/"feed a bear" wording only for students and "students" for owls everywhere (composer hints, "Unanswered" label). Copy lives in `src/lib/postKinds.ts`.
- **Author bears** (`AuthorTag`, `authorBadge()` in `src/lib/selectors.ts`): next to every author name on feed rows and on the post view (question, answers, replies) a small picture shows the author: a student's bear at their current weight class (from FED weight, so it changes as they feed) or a TA/professor's owl at their level. The bear is drawn in proportion to the tier (a tier 0 cub at 60% of the slot up to tier 9 filling it), all standing on one baseline, so a skinny bear looks smaller than a chonky one. On someone else's anonymous post the viewer gets a plain **grey bear** (fixed size) instead, since the real one would give the author away; the author sees their own bear, and owls (who see every name) see the real one. Never show a real bear where the name is hidden.
- **Header:** a home icon next to the "Ask the Beary Best" title is the link to the home screen (all my classes) from everywhere; there is no separate "My classes" button.
- Profile: a student's bear image for the tier (`assets/bears/bear-{tier}.png`), bear name, weight, fed fish/berry totals, questions asked / answers given. On **your own** profile it also has the pantry with Feed 1 fish / Feed 1 berry / Feed all and the animation. Other people's profiles show fed weight only. An owl's profile shows their owl, level, progress and counts instead of a bear.
- Show an active-event banner on the Feed ("2× fish until Fri 11:59pm").
- Keep styling plain and friendly. Bear art is the 10 provided PNG sprites (skinniest to fattest).

## Testing and verification

- Unit tests for `lib/bear.ts` (weight, tiers, floor at 0).
- SQL behavior tests (in `supabase/tests/` or documented manual script) covering: question/answer food, vote change/retract nets to zero, self-vote rejected, overlapping events pick the max, owl re-score writes a delta, anonymity masking for students vs owls.
- After UI work, run the dev server and click through the golden path (join → ask → answer from a second account → upvote → check weight) before reporting done.

## Out of scope (do not build unless asked)

Gemini grading, inactivity decay and scheduled jobs (weight loss would apply to fed weight), rich text/LaTeX, class zoo visuals, friend visits and quizzes, additional food types, SSO/LTI, `@brown.edu` allowlist (a signup trigger toggle may be added later).

## Current status

Live and verified against the real Supabase project: sign-up/sign-in, joining EDUC 1485, posting, voting, owl tools, events, sections and the access rules (the check suite passed). Feeding and owl levels (migrations `20261203000000_feeding.sql`, `20261203000001_owl_levels.sql`) have been applied to the live database by the owner. The optional-body and berry-for-a-general-post change is `20261203000002_post_berry_optional_body.sql`: until the owner runs it, the live database still rejects an empty body and gives no berry for a general post (see "Deploys can run ahead of the SQL"). Owl pictures are done: `src/assets/owls/owl-0.png` … `owl-9.png` (140x200 canvases, bottom-aligned) were sliced from the owner's uploaded 2x5 sprite sheet, kept as `src/assets/owls/owls-sheet.png`.

## Milestones

1. Scaffold, UI, post types, replies, sections, split Feed, leaderboard, multi-class home (done)
2. Supabase schema, functions, tests, login, data layer; deployed on Vercel and verified live (done)
3. Feeding (pantry, feed buttons, animation) and owl progression (done and applied)
4. Owl sprite pictures (done)
5. Later: class creation in-app, password reset (needs real emails), realtime instead of polling, edit answers/replies, Gemini grading, inactivity decay

## Working agreements

- Prefer small, reviewable commits; do not create PRs unless asked.
- Keep game constants in `course_settings`, never hardcoded in the UI.
- Business rules go in the database (triggers/RLS), not only in the client.
- Ask before adding dependencies beyond the stack above.
