# Velvet

Private, 18+ dating app: veiled profiles, mutual reveals and vanishing media. Built with Expo (React Native, SDK 54), Supabase and Cloudflare R2.

## Getting started
```bash
git clone https://github.com/priyam-avinash/Velvet.git && cd Velvet
cp .env.example .env        # ask a maintainer for the dev values — never commit .env
npm install
npm run typecheck
npx expo start              # or ./start.command on macOS
```
Native modules (screen capture, media) need a development build: `eas build --profile development`. They don't run in Expo Go.

## Layout
| Path | What |
|---|---|
| `src/screens` | Onboarding, Discovery, Matches, Chat, Profile, Premium |
| `src/api` | The only place that talks to Supabase or Edge Functions |
| `src/components` | atoms / molecules (SafetySheet, ChatMedia, WingmanPanel, …) |
| `backend/supabase/migrations` | SQL migrations, applied in order. `0001` is destructive; never re-run it on a live project |
| `backend/functions` | Supabase Edge Functions (Deno). Deploy with `scripts/deploy-functions.sh` |
| `docs/RELEASE.md` | Release runbook. `docs/STORE_LISTING.md` covers store answers; `docs/legal/` has policy drafts |

## Working together
- `main` is always releasable. Do work on a branch: `feat/…`, `fix/…` or `chore/…`.
- Open a pull request into `main`. CI runs the typecheck and the secret checks. Get one review before merging.
- Database changes go in a **new** numbered migration (`0007_…sql`). Never edit an applied migration.
- All authorization lives in Postgres RLS and the Edge Functions. Never trust the client, and never put the service-role key in the app.
- Secrets live in `.env` (local), EAS env vars (builds) and `supabase secrets` (functions). None of them go in git.
