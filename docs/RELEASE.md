# Velvet v1.0 — Release runbook

Branch: `release/v1.0`. Work top to bottom. Items marked **(you)** need your accounts or decisions; everything else is already done in code.

---

## 0. What changed in this release branch

| Area | Change |
|---|---|
| Security | Migration `0006_release_hardening.sql`: users can no longer set their own `tier` / `is_verified`; 18+ enforced from `birth_date`; column-level grants on matches, messages and reveal requests; blocks respected everywhere; storage policies for `profile-media`. Tested against Postgres 16 (17 scenarios). |
| Edge Functions | `r2-sign-upload` and `r2-sign-read` now check match membership and choose the object key server-side, so users can't read or overwrite other users' media. New `delete-account` and `vanish-sweep`. `purge-session` now uses the auto-injected `SUPABASE_SERVICE_ROLE_KEY`; the old `SUPABASE_SERVICE_KEY` secret can't be set on Supabase. Removed the unused phone-OTP functions. |
| Store requirements | 18+ date-of-birth gate with Terms/Privacy acceptance, report + block (chat and discovery), in-app account deletion, legal/support links. |
| Honesty fixes | No fake profiles, fake matches, fake Wingman replies, fake "logged" screenshot warnings, or "messages vanish in 48h" claims. Media sending, voice notes and the vanish timer are real now. |
| Build | Removed `react-native-mmkv`, which broke native builds without nitro-modules, and the unused Face ID package. Added `expo-screen-capture`. Removed the placeholder EAS projectId and owner. |

The legacy migration `0001_init_v2.sql` **drops every table**. Never run it again on the live project.

---

## 1. Supabase backend (you)

### 1.1 Database
1. Dashboard → **Database → Extensions**: enable `pg_cron` and `pg_net`.
2. SQL editor → run `backend/supabase/migrations/0006_release_hardening.sql`. You can safely run it again.
3. Do **not** run `backend/supabase/dev-seed-demo-profiles.sql` on production. It was moved out of `migrations/` for that reason.

### 1.2 Auth (email OTP)
1. **Custom SMTP is mandatory.** Supabase's built-in mailer only sends to your own team's addresses and is heavily rate-limited. Use Resend, Postmark or SES under Auth → SMTP Settings, sending from your domain.
2. Auth → Email Templates → **Magic Link**: the body must contain `{{ .Token }}` so users get the 6-digit code. Example: `Your Velvet code is {{ .Token }}. It expires in 10 minutes.`
3. Auth → Rate limits: keep OTP at 1 per 60 s per email.

### 1.3 Edge Functions
```bash
# from the repo root, once: npm i -g supabase && supabase login
export SUPABASE_PROJECT_REF=xxxxxxxxxxxxxxxx
./scripts/deploy-functions.sh

# secrets (never commit these)
supabase secrets set --project-ref $SUPABASE_PROJECT_REF \
  ENVIRONMENT=production \
  PERPLEXITY_API_KEY=pplx-... \
  R2_ACCOUNT_ID=... R2_ACCESS_KEY=... R2_SECRET_KEY=... R2_BUCKET_NAME=velvet-media \
  CRON_SECRET=$(openssl rand -hex 32)
```
`ENVIRONMENT` must not be `development` in production, or the media functions return mock URLs.

### 1.4 Vanishing media schedule
Run this once in the SQL editor. Replace `<ref>` and `<CRON_SECRET>`:
```sql
select cron.schedule(
  'velvet-vanish-sweep', '* * * * *',
  $$ select net.http_post(
       url     := 'https://<ref>.supabase.co/functions/v1/vanish-sweep',
       headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
       body    := '{}'::jsonb) $$
);
```
Check it with `select * from cron.job_run_details order by start_time desc limit 5;`.

### 1.5 Cloudflare R2
- Make the bucket private (no public access); media is served only through signed URLs.
- CORS isn't needed because the app uploads natively.

### 1.6 Moderation (you)
Reports land in `public.reports` (status `open`). Both stores expect reports to be acted on promptly. The in-app copy promises review within 24 hours. Until there's an admin panel, review them in Table Editor and act with the service role:
- ban: `update profiles set deleted_at = now() where id = '<id>';`
- verify: `update profiles set is_verified = true where id = '<id>';`
- moderate photos: `update profile_photos set moderation_status = 'rejected' where id = '<id>';`

---

## 2. App build (you)

1. `npm install` on your Mac. The lockfile changed.
2. `npx eas init`. This creates the EAS project and writes `extra.eas.projectId` and `owner` into `app.json`.
3. Bundle IDs are `com.velvet.connect` for both platforms. If the App Store or Play says it's taken, change `ios.bundleIdentifier` and `android.package` now; they can't be changed after the first upload.
4. Set build-time env vars. `.env` is **not** uploaded to EAS, so without this the production app has no backend:
   ```bash
   for k in EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY EXPO_PUBLIC_SENTRY_DSN \
            EXPO_PUBLIC_TERMS_URL EXPO_PUBLIC_PRIVACY_URL EXPO_PUBLIC_GUIDELINES_URL \
            EXPO_PUBLIC_SUPPORT_EMAIL EXPO_PUBLIC_REVIEW_EMAIL; do
     eas env:create --environment production --name $k --value "<value>" --visibility plaintext
   done
   ```
5. Smoke-test on real devices first: `eas build --profile preview --platform all`. Use the checklist in section 5.
6. Release builds: `eas build --profile production --platform all`, then `eas submit -p ios` and `eas submit -p android`.

---

## 3. Public web pages (you)

Both stores need these at public URLs before submission. Drafts are in `docs/legal/`. **Have a lawyer review them**, then fill in the `[[…]]` placeholders and host them on your domain (Framer, GitHub Pages or Notion all work):

| Page | File | Used by |
|---|---|---|
| Privacy Policy | `docs/legal/privacy-policy.md` | App Store, Play, in-app |
| Terms of Service | `docs/legal/terms.md` | in-app |
| Community Guidelines + child-safety (CSAE) standards | `docs/legal/community-guidelines.md` | Play Child Safety Standards, in-app |
| Account deletion | `docs/legal/delete-account.md` | Play Data safety, required web link |

India: the IT Rules 2021 require a named **Grievance Officer** with contact details published on the platform. The DPDP Act 2023 applies to the personal data you process. Both are covered in the drafts as placeholders.

---

## 4. Store listings (you)

See `docs/STORE_LISTING.md` for copy, the Data safety and App Privacy answers, age-rating answers and review notes.

**App review login.** Reviewers can't read an OTP email. Create a demo user in Supabase (Auth → Users → Add user, auto-confirm) with a **6-digit numeric password**. Complete onboarding with it once, and set `EXPO_PUBLIC_REVIEW_EMAIL` to its email. That account signs in by typing the password into the code boxes. Put the email and password in the review notes.

---

## 5. Pre-submission device checklist

- [ ] New email → OTP arrives from your SMTP → Age step rejects under-18 → onboarding completes (try the LGBTQ+ option too)
- [ ] Returning user on a fresh install skips onboarding
- [ ] Two test accounts like each other → "A Connection" appears only on the mutual like
- [ ] Text, photo, video and voice note send and arrive in real time
- [ ] Photo with a 10 s timer: the receiver opens it, it disappears within about a minute, and the object is gone from R2
- [ ] Android: a screenshot in chat comes out black. iOS: a screenshot shows the warning, and the app switcher shows a blurred preview
- [ ] Report from chat → row in `reports`, both users disappear from each other, chat closes
- [ ] Purge → messages and media gone
- [ ] Delete account → user gone from Auth, storage folder empty, the other side's match disappears
- [ ] Wingman returns a suggestion (needs `PERPLEXITY_API_KEY`)
- [ ] Privacy, Terms, Guidelines and Support links open
- [ ] Review account signs in with its password

---

## 6. Known risks and open items

- **Decoy Mode** (fake Finance Tracker screen) is kept by your decision. App Store guideline 2.3.1 forbids hidden or disguised features. If review rejects it, delete `DecoyScreen` and the two buttons in `ProfileScreen`, then resubmit.
- **Payments**: the Upgrade button shows "Memberships open soon". To finish, follow the plan in `src/lib/purchases.ts`: StoreKit and Play Billing via RevenueCat, plus a webhook that sets `profiles.tier`. Clients can no longer set the tier themselves. Store rules don't allow other payment methods for digital memberships.
- **Positioning**: Google Play bans "sugar dating" (compensated arrangements). I removed "Gifting" and the "Frequency preference" card. Keep the "Lifestyle tier" copy away from money-for-companionship in the store listing and screenshots.
- **Photo moderation** is manual (`moderation_status`). Photos are shown only to mutually revealed matches, which limits exposure. Consider automated nudity screening later.
- **Push notifications** aren't implemented. The notification permission is blocked until they are.
- `expo-av` is deprecated as of SDK 54 and removed in SDK 55. Migrate to `expo-audio` / `expo-video` before upgrading Expo.
