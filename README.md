# Fat Bear Ed Stem

*Ask the beary best.* An Ed Stem–style Q&A board where students feed their bear by answering each other's questions. See `DESIGN.md` (overview) and `CLAUDE.md` (full build spec).

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm run test
npm run build
```

The baseline runs on in-memory demo data: use the **Viewing as** menu to switch between students and owls. Supabase setup (migrations, auth) comes next; copy `.env.example` to `.env.local` when it's ready.
