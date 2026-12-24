# Running Gymo for real gyms

How to set up and run the live service: a **test** and a **live** Supabase project, crash reports,
automatic checks on GitHub, releases, backups and restores.

| Environment | What it is for | Settings file | Supabase project |
| --- | --- | --- | --- |
| local | Building features on your computer | `.env.local` | Docker (`npm run db:start`) |
| **staging** | Trying every change before gyms get it. Shows a **TEST** badge | `.env.staging.local` | `gymo-staging` |
| **production** | The app gyms and members use | `.env.production.local` | `gymo` |

The `.env.*.local` files hold passwords and keys. Git ignores them; never send them to anyone, and
keep a copy in a password manager. `.env.example` lists every value.

## Launch checklist

- [ ] Two Supabase projects, set up as in [1](#1-supabase-projects) and [2](#2-dashboard-settings-both-projects)
- [ ] `npm run check:supabase -- staging` and `npm run check:supabase` both all ✓
- [ ] You are a Gymo admin on live, with the support phone and wallet accounts set ([3](#3-first-admin-support-phone-and-wallets))
- [ ] Crash reports on, with IP addresses turned off in Sentry ([4](#4-crash-reports-sentry))
- [ ] Push notifications: Firebase, the push function and its secrets ([Push notifications](#push-notifications))
- [ ] GitHub checks pass; the deploy workflow has its secrets ([5](#5-github))
- [ ] Live project on the Pro plan (daily backups), and `npm run backup` scheduled ([7](#7-backups))
- [ ] A restore practised once ([8](#8-restore))
- [ ] Privacy policy and terms reviewed by a lawyer and a native Burmese speaker (`src/legal/content.ts`)
- [ ] Website settings filled in and published ([The website](#the-website))
- [ ] Android app on Google Play ([PLAY-STORE.md](PLAY-STORE.md))

## 1. Supabase projects

1. At https://supabase.com create an organization, then two projects: **gymo-staging** and **gymo**.
   Pick the **Singapore** region (closest to Myanmar). Give each its own strong database password.
2. Plans: put **gymo** on **Pro**. It gets daily backups kept for 7 days, and it is never paused.
   Free projects pause after a week without use, which is fine for staging only.
   Point-in-time recovery (an add-on) lets you go back to any minute. Consider it once many gyms pay.
3. For each project, copy `.env.example` to its file and fill it in:

   | Value | Where to find it |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project Settings → Data API → Project URL (`https://<ref>.supabase.co`) |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable** key |
   | `VITE_SENTRY_DSN` | Sentry, see [4](#4-crash-reports-sentry) |
   | `SUPABASE_DB_URL` | **Connect** (top bar) → **Session pooler** string, with `[YOUR-PASSWORD]` replaced. Not the transaction pooler (port 6543) |
   | `SUPABASE_SECRET_KEY` | Project Settings → API Keys → **Secret** key. Only the backup scripts use it |

   Only values starting with `VITE_` go into the app. `check:supabase` fails if a secret is in one.
4. Install the database on each: `npm run db:push:staging`, then `npm run db:push:production`.
   This installs the tables, security rules, functions and the photo storage. The demo data is never sent.
   It also schedules the database's own jobs with pg_cron (SQL editor: `select jobname, schedule from cron.job`):
   `gymo-monthly-expenses` adds owners' monthly costs on their day, and the push jobs are described under
   [Push notifications](#push-notifications).

## 2. Dashboard settings (both projects)

Gymo logins are phone numbers stored as `959…@phone.gymo.app` addresses, which cannot receive mail.

- **Authentication → Sign In / Providers → Email**: on, sign-ups allowed, **"Confirm email" off**.
- **Minimum password length: 8**, the same as the app asks for (Authentication → password settings).
- **Authentication → URL Configuration → Site URL**: your web app's address (step 6). Add
  `capacitor://localhost` and `https://localhost` (the phone apps) to the redirect URLs.
- **Authentication → Rate Limits**: keep the defaults. They slow down password guessing.
- **Database → Settings → SSL**: enforce SSL connections.

Then `npm run check:supabase -- staging` and `npm run check:supabase` check the parts that can be read
from outside.

## 3. First admin, support phone and wallets

1. Open the live app and create your own gym account with your phone number, so you have a login.
2. Supabase → **SQL Editor** on the live project: `select private.add_gymo_admin('09xxxxxxxxx');`
   with that phone number.
3. Put the **admin app** online. It is a separate website, not part of the gym app or the phone apps,
   so gym owners, staff and members never see it:
   - `npm run build:admin` builds it into `dist-admin/` from the same `.env` files as the gym app
     (`.env.production.local` for live). Host that folder on its own private address (for example
     `admin.yourdomain.com`, not linked from anywhere) and route every path to `index.html`.
   - Put a second lock in front of it: Cloudflare Access (free for small teams) or your host's password
     protection, so only the Gymo team's emails can even open the page.
   - The page tells search engines not to list it (`noindex` and `robots.txt`). Only Gymo admins can log in:
     anyone else is logged straight out, and the database checks every admin call as well.
   - On your computer: `npm run admin` (http://localhost:5174, your local Supabase) or `npm run admin:demo`
     (offline demo: log in as 09 123 456 789 with any password).
4. In the admin app, set the **support phone** (shown on "Forgot password?" and the plan page)
   and the **wallet accounts** gyms pay Gymo to (KBZPay, WavePay…).
5. Do the same on staging with a test phone, to try payments there.

The admin app opens on **Overview**, the daily check for the Gymo team:
- **Plan income a month**: what the plans of paying gyms add up to, and how much of it is from gyms paying late.
- **Free trial, new gyms, trial to paid** (gyms that paid at least once, out of those whose trial is over)
  and active members across all gyms.
- **Income confirmed**: the payments you confirmed in each of the last 6 months (summed in the database, in Myanmar time).
- **Gyms by status and plan**: tap a status to open the Gyms tab filtered to it.
- **Needs attention**: gyms paying late, paid time or trial ending within 7 days, no check-in for 14 days
  (or none since joining a week ago), and gyms at 90% of their plan's member limit. Tap one to call or change its plan.

## 4. Crash reports (Sentry)

Without this, you only hear about a crash when a gym owner calls. With it, every crash comes with what
went wrong, on which screen, and the app version, but no names or phone numbers.

1. At https://sentry.io create an organization and one **React** project named `gymo`. The free
   Developer plan (5,000 errors a month) is enough to start.
2. Project Settings → Client Keys (DSN): put the DSN in **both** `.env.staging.local` and
   `.env.production.local`. Reports say which app they came from (`environment` is `staging` or `production`).
3. **Project Settings → Security & Privacy**: turn on **Data Scrubber** and **Use Default Scrubbers**, and
   **Prevent Storing of IP Addresses**. The app already removes personal details
   (`src/lib/monitoring.ts`). These settings are a second line of protection.
4. **Alerts**: an email for every new kind of error is a good start.
5. Readable stack traces (optional, recommended): Settings → Auth Tokens → create an organization
   token, and put `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT=gymo` in `.env.production.local`.
   `npm run build` then uploads source maps to Sentry and deletes them from `dist/`, so they are not
   published with the app.

The privacy policy already says the app sends crash reports to Sentry. Keep it in step if you change
what is collected.

## 5. GitHub

- **CI** (`.github/workflows/ci.yml`) runs on every push and pull request. It runs lint, type checks
  and both builds, then starts a fresh Supabase and runs every migration, the security tests
  (`supabase/tests`), the schema lint, and checks `database.types.ts` is up to date.
- Settings → Branches → protect `main`: require the **App** and **Database** checks to pass.
- **Deploy database** (`.github/workflows/deploy-database.yml`) pushes migrations from GitHub instead of
  your computer, by hand: Actions → Deploy database → Run workflow. It is a dry run unless you untick it.
  Setup: Settings → Environments → create `staging` and `production`. Give each a secret
  `SUPABASE_DB_URL`, and give `production` **required reviewers** (you), so a live change waits for approval.

## 6. Hosting the web app

Any static host works (Cloudflare Pages, Netlify, Vercel). Build command `npm run build`, output
folder `dist`. Set the `VITE_*` values from `.env.production.local` in the host's environment
settings, and `SENTRY_*` too for source maps. Send every path to `index.html` (single-page app).
A second site built with `npm run build:staging` (and the staging values) gives testers the TEST app.

The phone apps: `npm run sync` (or `android` / `ios`) builds with `.env.production.local` after
checking it. Publishing to Google Play: [PLAY-STORE.md](PLAY-STORE.md).

## The website

`website/` is Gymo's sales page: what it does, screenshots, prices, questions, in English (`/`) and
Burmese (`/my/`). Plain HTML and CSS, so it loads fast on mobile data.

1. Fill in `website/site.config.mjs`: the site's address, the web app's address (the "Start free"
   buttons open `<appUrl>/welcome?mode=create`), the support phone (Call and Viber buttons), and later
   the Play Store link. Keep the prices in step with `public.subscription_plans`.
2. Words are in `website/content.mjs`. Have a native speaker check the Burmese.
3. `npm run website` builds it into `website/dist/`. Host it like the web app (Cloudflare Pages: build
   command `npm run website`, output folder `website/dist`), on your main address such as `gymo.app`,
   with the app on `app.gymo.app`.
4. After the app's look changes, retake the screenshots: `npm run build:demo`, then
   `npx vite preview --outDir dist --port 5197` in another terminal, then `npm run website:screens`
   and `npm run website`. They come from the demo, so no real person is shown.

Gym invite links work too: `<appUrl>/welcome?code=POWER1` opens Join with the code filled in.

## Push notifications

The Android app gets notifications: an announcement, a comment on your post, a renewed membership,
a member joining (owner and front desk), a booked class starting within the hour (checked every 5
minutes by the `gymo-class-reminders` job), and at 9:00 a membership ending in 3 days, today or
yesterday, the front desk's list for the week, and the Gymo plan ending (owner, status only). People
turn them on from a card on Home or in Settings.

How it works: the database queues them (`supabase/migrations/20270107000000_push_notifications.sql`),
pg_cron calls the `push` Edge Function every minute while the queue has rows, and the function sends
them through Firebase Cloud Messaging (FCM), which is free. The words are in
`supabase/functions/push/messages.ts`, in English and Burmese (`npm run test:push` tests it).

Set it up once (the same Firebase project can serve staging and live):

1. **Firebase:** at [console.firebase.google.com](https://console.firebase.google.com) create a
   project named Gymo (Google Analytics not needed). Add an Android app with the package name
   `com.gymo.app`, download `google-services.json` and put it in `android/app/`. App builds made
   after that have notifications (`npm run android:release`); without the file the app never asks.
   The file holds no secrets (Firebase says so); commit it or keep it next to the upload key.
2. **Service account:** Firebase → Project settings → Service accounts → Generate new private key.
   That JSON file *is* secret: keep it in your password manager.
3. **The function and its secrets**, for each Supabase project (`<ref>` is in the project's URL):

   ```sh
   npx supabase functions deploy push --project-ref <ref>
   npx supabase secrets set --project-ref <ref> PUSH_SECRET=<a long random string> FCM_SERVICE_ACCOUNT="$(cat service-account.json)"
   ```

4. **Tell the database where the function is.** In the SQL editor, with the same random string:

   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/push', 'push_url');
   select vault.create_secret('<the same long random string>', 'push_secret');
   ```

5. **Try it:** turn on notifications in the app on a phone, then post an announcement from another
   account. It should arrive within a minute.

If nothing arrives: Edge Functions → push → Logs shows each run (`taken`, `sent`, `failed`, `dead`).
In the SQL editor, `select * from cron.job_run_details order by start_time desc limit 5` shows the
scheduled jobs, and `select * from net._http_response order by created desc limit 5` the calls to the
function (401: the two secrets differ). Without the secrets, nothing is sent and queued
notifications are thrown away after a day.

Push isn't in the iPhone app yet (it needs an Apple developer account and APNs).

## Releasing a change

1. Locally: write the migration, `npm run db:test`, and try the app with `npm run dev`.
2. Raise `version` in `package.json` (Sentry groups crash reports by version). Push. CI must pass.
3. `npm run db:push:staging`, then `npm run build:staging` and try the change on the TEST app.
4. `npm run backup` (live), then `npm run db:push:production`. It lists the migrations and asks you to
   type `production`.
5. Deploy the web app, and `npm run sync` for the phone apps.

Migrations go out before the app, so they must keep working with the app version already on phones.
Add columns and functions; remove old ones only in a later release, once phones have updated.

## 7. Backups

- **Supabase (Pro)** keeps a daily database backup for 7 days: Database → Backups. It does **not**
  include the photos (payment screenshots, progress photos, posts).
- **`npm run backup`** copies the live database **and all photos** to `backups/production/`
  (`-- staging` for the test project, `-- --out D:\gymo-backups` for another folder). It needs Docker
  running, `SUPABASE_DB_URL` and `SUPABASE_SECRET_KEY`. Only new photos download, so later runs are quick.
- Each run makes a dated folder: `roles.sql`, `schema.sql`, `data.sql`, `history-schema.sql`,
  `history.sql`. Copies older than 30 days are removed (`BACKUP_KEEP_DAYS`), keeping at least the newest 3.
  Photos deleted from the project are removed from the backup 30 days later. That keeps the privacy
  policy's promise that deleted accounts leave the backups too.
- Run it weekly, and before every live migration. Windows: Task Scheduler → Create Basic Task →
  weekly → program `cmd`, arguments `/c cd /d C:\path\to\GYM && npm run backup >> backups\backup.log 2>&1`
  (Docker Desktop must be running).
- Keep a second copy away from this computer, such as an encrypted cloud folder or an external drive.
  The backup holds every member's data and password hashes, so treat it like the live database.

## 8. Restore

Practise once before launch, then every few months, on a **new, empty** Supabase project. Never restore
on top of live: a restore is for a lost or broken project.

1. Create a new project (free plan is fine for the practice) and turn off "Confirm email" as in step 2.
2. Restore the database from a backup folder, with Docker (PowerShell, in the backup's dated folder):

   ```powershell
   docker run --rm -v "${PWD}:/b" postgres:17 psql "<new project's SUPABASE_DB_URL>" `
     --single-transaction -v ON_ERROR_STOP=1 `
     -f /b/roles.sql -f /b/schema.sql -f /b/history-schema.sql `
     -c "SET session_replication_role = replica" -f /b/data.sql -f /b/history.sql
   ```

   (`session_replication_role = replica` loads the rows without firing Gymo's triggers, so locked gyms,
   used exercises and so on load as they were.)
3. Photos: put the new project's URL and secret key in `.env.staging.local` for the moment, then
   `node scripts/restore-photos.mjs staging backups/production/storage`. It only adds missing photos.
4. Build with `npm run build:staging`, log in as an owner and a member, and check that members,
   payments and photos are there.
5. For a real recovery, point `.env.production.local` (and the web host) at the restored project and
   release the app. For a practice, delete the practice project and put the staging values back.

## Costs to plan for

| Service | Plan | Roughly |
| --- | --- | --- |
| Supabase live | Pro | USD 25 a month, plus usage above the included amounts |
| Supabase staging | Free | 0 |
| Sentry | Developer | 0 (5,000 errors a month) |
| GitHub Actions | Free | 0 within the free minutes |
| Web hosting | Cloudflare Pages / Netlify free tier | 0 |

Check each service's pricing page before launch; prices change.
