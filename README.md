# Gymo

**Train together. Grow together.** (အတူကျင့်၊ အတူတိုးတက်)

Gym management app for the Myanmar market, with screens for gym owners and gym members.
It is built as a web app first and packaged for Android and iOS with Capacitor.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
```

On the welcome screen, pick a demo account (owner **Ko Zaw** or a member), or join with gym code `POWER1`.
Data is stored in the browser's localStorage. **Reset demo data** on the welcome screen restores the sample gym.

## Web app (PWA)

`npm run build` writes an installable web app to `dist/`: a manifest, icons, and a service worker that caches
the whole app so it opens with no connection. Host `dist/` on any static host (Vercel, Netlify, Cloudflare Pages)
and route every path to `index.html`. Test the production build locally with `npx vite preview`.

## Android and iOS apps

The native projects live in `android/` and `ios/` (Capacitor 9, app id `com.gymo.app`).

| Command | What it does |
|---|---|
| `npm run sync` | Build the web app and copy it into both native projects |
| `npm run android` | Build, sync, and open the project in Android Studio |
| `npm run ios` | Build, sync, and open the project in Xcode (Mac only) |
| `npm run assets` | Regenerate app icons and splash screens from `assets/*.png` |

- **Android** needs **JDK 21** (Android Studio includes it) and the Android SDK.
  From the command line: `cd android && ./gradlew assembleDebug` (APK in `android/app/build/outputs/apk/debug/`).
- **iOS** builds only on a Mac with Xcode. On Windows, `npx cap sync ios` stops at creating Swift package links
  (Windows blocks symlinks unless Developer Mode is on); running `npx cap sync ios` on the Mac completes it.
- Native behaviour lives in `src/native.ts`: splash screen, status bar, Android back button
  (closes the app on a tab's first screen), and the service worker (web only).

## Database (Supabase)

The schema, security rules and server functions are in `supabase/migrations/`; local demo data is in
`supabase/seed.sql`. A local Supabase needs Docker Desktop running.

**Which backend the app uses:** with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set (copy
`.env.example` to `.env.local`) the app uses Supabase, with real accounts. Without them it runs the offline
demo, which keeps everything in the browser and offers one-tap demo accounts. `npm run dev:demo` and
`npm run build:demo` force the demo even when `.env.local` exists. Screens call `src/data/api.ts`, which picks
`supabaseApi.ts` or `mockApi.ts`; both have the same functions.

| Command | What it does |
| --- | --- |
| `npm run db:start` | Start the local Supabase (API on port 55321, Studio on http://127.0.0.1:55323) |
| `npm run db:reset` | Recreate the local database from the migrations and the demo data |
| `npm run db:test` | Run the security tests in `supabase/tests/` |
| `npm run db:lint` | Check the schema for errors |
| `npm run db:types` | Regenerate `src/data/database.types.ts` after a schema change |
| `npm run db:stop` | Stop the local Supabase |

- Ports are 553xx, not Supabase's default 543xx, so Gymo can run beside another local Supabase project.
- Demo logins (password `gymo1234`): owner 09 123 456 789, members 09 250 111 222, 09 420 333 444
  (3 days left) and 09 790 555 666 (expired). Logins use the phone as an email-style account,
  `959…@phone.gymo.app`, because SMS codes are costly and unreliable in Myanmar.
- Every table has row level security: members see their own data plus the gym's shared content, the
  owner manages their gym, and no gym can see another. Server errors use an i18n key as the message.
- A member the owner added has no account until they join with the gym code and the same phone,
  which links the account to that member.

## Going live: hosted Supabase

Phones cannot reach the local Supabase on your computer, so real users need a hosted project.
`npm run dev` keeps using the local one (`.env.local`); builds use the hosted one (`.env.production.local`).

1. Sign up at https://supabase.com and create a project. Pick the **Singapore** region (closest to Myanmar)
   and save the database password somewhere safe.
2. `npx supabase login` (opens the browser), then `npm run db:link` and choose the project.
3. `npm run db:push` installs the schema, security rules and storage bucket. It never sends the demo data.
4. In the dashboard, **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email".
   Logins use internal `…@phone.gymo.app` addresses that cannot receive mail.
5. **Project Settings → API Keys**: put the project URL and the **publishable** key in `.env.production.local`
   (same format as `.env.example`). Never use the secret key in the app.
6. `npm run check:supabase` checks all of the above. `npm run sync`, `android` and `ios` run it first,
   so a phone build cannot ship pointing at your computer or with the secret key.
7. `npm run build` for the web app, `npm run sync` for the phone apps.

Later schema changes: add a new file in `supabase/migrations/`, test it locally with `npm run db:reset`
and `npm run db:test`, then `npm run db:push`. The free plan pauses a project after a week without use;
a paid plan adds daily backups.

## Live updates

Posts, likes, comments, announcements and check-ins reach other phones within about a second, through
Supabase Realtime (`src/data/live.ts`). Realtime applies the same security rules, so nobody hears about
another gym's data. After a phone wakes up or reconnects, those screens refresh in case something was missed.

## Stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite, Ionic React 9 (iOS look on every platform) |
| Routing | React Router 7 through `@ionic/react-router` |
| Native | Capacitor (`capacitor.config.ts`, app id `com.gymo.app`) |
| Data | Supabase (Postgres, auth, storage) through `src/data/api.ts`, with TanStack Query; offline demo without a server |
| State | Zustand (`src/store/session.ts`: logged-in user, role, language) |
| Languages | i18next, English and Burmese (`src/i18n/en.ts`, `src/i18n/my.ts`) |
| Toasts | [Ding](https://ding.yusufcengiz.dev/) (`@yusufceng1z/ding-react`) |

## Project layout

```
src/
  App.tsx              routes by role: /welcome, /owner/*, /member/* (each loaded on demand)
  native.ts            Android / iOS / PWA platform setup
  data/
    types.ts           domain model used by every screen
    api.ts             all reads and writes: picks Supabase or the offline demo
    supabaseApi.ts     Supabase version: maps rows to types, uploads photos, translates errors
    mockApi.ts         offline demo version (localStorage), with seed.ts
    supabase.ts        Supabase client (null when not configured)
    database.types.ts  generated from the schema by npm run db:types
    queries.ts         React Query hooks used by screens
  lib/
    notify.ts          runAction / useAction: every action shows a Ding toast
    dates.ts           membership status, days left, MMK formatting
  i18n/                translations
  pages/
    auth/              welcome, demo login, join with gym code
    owner/             owner tabs: Home, Members, Workouts, Community, More
    member/            member tabs: Today, Progress, Community, Me
    shared/            screens used by both roles (Community feed)
  components/          shared UI
  theme/               Ionic colours (brand orange #FF5A1F) and shared styles
```

## Conventions

- **Every user action goes through `useAction().run(fn, { loading, success })`** in `src/lib/notify.ts`.
  It shows a Ding loading toast, then a success toast or a translated error, and refreshes cached data.
- To show a translated error, throw `new AppError('errors.someKey')`; in SQL, `raise exception 'errors.someKey'`.
- Add every new UI string to both `en.ts` and `my.ts`. TypeScript fails the build if `my.ts` is missing a key.
- Burmese translations should be reviewed by a native speaker before launch.
