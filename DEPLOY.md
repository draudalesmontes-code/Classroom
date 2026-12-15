# Deploy Homeroom on Vercel and Supabase

Homeroom is a teacher-only slide tool. Sign-in is invite-only Supabase Auth. Plans, decks, slides, sources, and uploads belong to the signed-in user through row level security. There is no student view.

Do not publish this app on Grok Build. If a Grok Build publish card is still open, dismiss it.

## 1. Create the Supabase project

1. In the Supabase dashboard, create a project in your own account.
2. Open **SQL Editor** and run every file in `supabase/migrations` in filename order.
   Those files create the tables, the private `sources` storage bucket, the storage policies, and the row level security policies.
3. If you use the Supabase CLI instead, from this repo run `supabase link` and `supabase db push`. Docker has to be running for `supabase start`. This machine could not start Docker, so the migration was checked against embedded Postgres, not a live Supabase API.
4. If `supabase start` rejects a key in `supabase/config.toml`, run `supabase init` in a scratch directory and copy the keys it writes, keeping `enable_signup = false` and `enable_anonymous_sign_ins = false`.

## 2. Turn off public sign-up

1. Authentication → Sign In / Providers → Email.
2. Turn **off** “Allow new users to sign up”.
3. Turn **off** anonymous sign-ins.
4. Leave email confirmations on.
5. Authentication → URL Configuration:
   - Site URL: your Vercel URL, for example `https://homeroom.vercel.app`
   - Redirect URLs: `https://homeroom.vercel.app/auth/confirm` and, for local work, `http://127.0.0.1:3000/auth/confirm`
6. Invite links expire after about an hour (Authentication → Email → Email OTP expiration).

## 3. Invite a tester

Dashboard: Authentication → Users → Add user → **Send invitation**. The invite lands on `/auth/confirm` and then `/settings?welcome=1`, where they set a password (at least 8 characters).

Or, from a machine that has the service role key:

```bash
node scripts/invite-tester.mjs mom@example.com https://homeroom.vercel.app
```

The script reads `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment or from `.env.local`. It does not print those values. Never put the service role key in `NEXT_PUBLIC_` or in `src/`.

Paste the **service_role** secret from Project Settings → API into `SUPABASE_SERVICE_ROLE_KEY`. Do not paste the anon key there. Newer projects may label that secret `sb_secret_`; it still belongs in `SUPABASE_SERVICE_ROLE_KEY`.

## 4. Create the Vercel project

1. Create an empty GitHub repository in your account and tell the agent the clone URL. This agent can push the branch after that repository is granted. It cannot create the GitHub repository for you.
2. In Vercel, import that GitHub repository. Framework preset: Next.js. Do not set a custom install or build command.
3. Project → Settings → Environment Variables. Add these and nothing else for Homeroom:

| Name | Where it comes from | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Public. `https://…supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → anon public key | Public. Safe in the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service_role secret | Server and the invite script only. Not `NEXT_PUBLIC_`. The Next.js app does not read it. |
| `OPENAI_API_KEY` | platform.openai.com API keys | So Homeroom can draft outlines and decks. Leave it empty to keep the sample planner. Do not paste it into chat. |
| `OPENAI_MODEL` | optional | Defaults to `gpt-6.1-terra` when unset. |

4. Deploy. Open the Vercel URL, sign in with the invited account, and create a plan.

Locally, copy `.env.example` to `.env.local` and fill the same names. `.env.local` is gitignored.

## 5. PDF export

Each deck has **Download PDF** and **Print to PDF**. Download runs `src/app/api/plans/[planId]/days/[day]/pdf/route.ts` with `@sparticuz/chromium` and `puppeteer-core` (Node runtime, 60 second max, 1024 MB in `vercel.json`). Print opens a 16:9 print stylesheet and the browser’s print dialog.

Vercel Hobby limits (December 2026): function duration up to 300 seconds, memory up to 2 GB, uncompressed function size 250 MB. The packaged Chromium is about 74 MB compressed and expands in `/tmp` at runtime. The risk is that the traced function plus the extracted browser approaches the 250 MB uncompressed deploy limit, or that a cold start runs out of memory. If the download fails on Vercel, raise the function memory toward 1024–2048 MB in the project settings, or use Print to PDF. The AL2023 Chromium binary is what Vercel runs. A Debian or macOS laptop may fall back to `CHROME_PATH` or `/usr/bin/google-chrome-stable`.

## 6. Openverse

Image search is not built. For the volume of this prototype (you and one invited tester, a few lookups per lesson), Openverse does not need a registered application. Anonymous use is throttled — a public issue cites about 20 requests per minute and 200 per day — and registering a free OAuth application unlocks the higher standard tier. Register only if more teachers start searching.

## Separate projects

One Supabase project is one database. Use a second project if you want production data kept apart from experiments, and point Vercel’s production environment at that project’s URL and keys.
