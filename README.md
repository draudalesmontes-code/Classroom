# Homeroom

Homeroom drafts lesson decks for teachers from links and files they provide, then lets them edit the slides.

Hosting is Vercel. Postgres, file storage, and invite-only sign-in are Supabase. See [DEPLOY.md](DEPLOY.md) for the exact setup.

```bash
npm install
cp .env.example .env.local
npm run dev
```

`npm test` checks source handling, row level security for two teachers, and that a deck becomes a PDF. `npm run typecheck` and `npm run build` should pass before a deploy.

The sample planner runs when `OPENAI_API_KEY` is empty. It quotes the uploaded sources and does not call OpenAI.
