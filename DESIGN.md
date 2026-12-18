# Ask the Beary Best — Design

A class discussion board (like Ed Stem) where answering classmates' questions feeds your bear. Proof of concept / studying aid. Nothing here affects grades.

## Concept

- **Students** each get a **bear**. Answering questions and earning upvotes earns **fish**; asking questions earns **berries**. More food → fatter bear.
- **Owls** (TAs and professors) moderate, endorse answers with a base score, and run bonus events.
- **Every class has its own bear.** Someone in four classes has four bears with separate names and weights, and can be a student in one class and an owl in another.
- Food you earn goes into a private **pantry**; your bear's weight is the food you have **fed** it. Feed from your profile (feed 1 fish, 1 berry, or all) and watch the food fly to the bear.
- Weight is derived from fed food: `weight = fish × LBS_PER_FISH + berries × LBS_PER_BERRY` (defaults 5 lbs and 1 lb, configurable per course).

## Roles

| Role | Can do |
|---|---|
| Student | Ask questions, write posts and comments, answer, vote (not on own posts), post anonymously, view profiles |
| Owl | Everything above, plus: post announcements, score students' answers (not other owls' answers), delete/pin posts, give answers a 0–5 base score, create bonus events, see anonymous authors |

## Bears next to names

Every name on the feed and on posts has the author's bear beside it, drawn at that author's weight class (a TA or professor shows their owl). Anonymous posts get a plain grey bear so nothing is given away.

## Owls level up

TAs and professors have no bear, but they progress too: every **2 answers** to other people's questions moves an owl up a level, through ten owls from a Baby Owl to a Wise Old Owl. The owl, its level and its progress show on their profile and class card.

## Post types

| Type | Who | Replies | Earns food? |
|---|---|---|---|
| Question | Anyone | Answers | Yes (berries for asking; fish for answers and upvotes; none for answering your own question) |
| Post (general) | Anyone | Comments | 1 berry for posting; comments and votes earn nothing |
| Announcement | Owls only | None | No; pinned to the top |

Every answer and comment can be replied to (replies are nested one level, earn nothing and aren't voted on). Authors can revise their own question or post. Owls set up **sections** (like Ed categories) and posts can be tagged with one; the board filters by type, section, unanswered and search.

## Earning rules

| Action | Reward |
|---|---|
| Post a question | +1 berry (configurable) |
| Post a general post | +1 berry (configurable) |
| Someone upvotes your question | +1 berry (downvote: −1) |
| Post an answer | +1 fish (configurable) |
| Someone upvotes your answer | +1 fish (downvote: −1) |
| Owl scores your answer 0–5 | +score fish (changes apply as the difference) |

- Voting is one step at a time: ▲ adds 1 to the score and ▼ subtracts 1, and each person's own vote stays between −1 and +1. The score grows as more people vote.
- No self-voting. A question starts with one upvote (the asker's own), which earns nothing.
- Totals never go below 0.
- **Bonus events** (e.g. "Finals eve: 2× fish") multiply anything earned while the event is active. A vote counts at the time it was cast, not when the post was written.
- Anonymous posts hide the author from students but still earn food. Owls can always see who wrote them.

## Bears

Static art, 10 tiers from Hungry Cub to Fat Bear Champion (default thresholds in lbs: 20, 40, 70, 100, 150, 200, 300, 450, 600). Thresholds are configurable.

## Screens

1. **Sign in / create account**: just a username, a display name and a password; then join a class with its code (the demo class is EDUC 1485). Students and TAs/professors use different codes.
2. **Home**: all my classes (even if just one), each showing my bear and weight there, plus "Join a class" with a code.
3. **Feed** (split view, like Ed): the post list on the left with search and filters (type, section, unanswered, sort); the selected post, or the new-post composer, on the right.
4. **Post view** (right pane): answers (questions) or comments (posts), nested replies, voting, owl score badges, owl delete/pin.
5. **Leaderboard**: every student in the class ranked by bear weight, showing student name, bear name and weight (owls aren't ranked; your row is highlighted).
6. **Profile** (head icon): the user's bear and weight, what they've fed it, and counts of questions asked and answers given (anonymous posts excluded from public counts). On your own profile: your pantry and the feed buttons. Owls see their owl and level. A small count on the head icon shows how much food is waiting.
7. **Owl panel** (gear icon, owls only): create and manage bonus events and sections.

## How it works

- **React + TypeScript (Vite)** frontend, **Supabase** (Postgres, Auth, row level security) backend, hosted on **Vercel**.
- All food goes into one append-only **ledger** (`fish_events`). Weight is always computed from it, so events, audits, leaderboards and, later, decay are easy.
- The browser can only read; every change goes through database functions that enforce the rules and write the ledger, so they can't be bypassed from the client.
- Anonymity is enforced in the database through a view that hides `author_id` from non-owls.

## Out of scope (for now)

Gemini grading, inactivity decay, rich text/LaTeX, owl progression, class zoo and leaderboard visuals, friend visits and quizzes, other food types, LMS/SSO integration.

## Milestones

1. Project scaffold, Supabase schema, auth, join code
2. Posts, answers, voting
3. Ledger triggers and bear weight
4. Profile page with bear tiers
5. Owl tools: base score, moderation, events
6. Polish, seed data, demo
7. Home screen and multi-class support (demo version done)
