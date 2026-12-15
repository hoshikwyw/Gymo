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

## Stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite, Ionic React 9 (iOS look on every platform) |
| Routing | React Router 7 through `@ionic/react-router` |
| Native | Capacitor (`capacitor.config.ts`, app id `com.gymo.app`) |
| Data | TanStack Query over `src/data/api.ts` (a localStorage mock for now, Supabase later) |
| State | Zustand (`src/store/session.ts`: logged-in user, role, language) |
| Languages | i18next, English and Burmese (`src/i18n/en.ts`, `src/i18n/my.ts`) |
| Toasts | [Ding](https://ding.yusufcengiz.dev/) (`@yusufceng1z/ding-react`) |

## Project layout

```
src/
  App.tsx              routes by role: /welcome, /owner/*, /member/* (each loaded on demand)
  native.ts            Android / iOS / PWA platform setup
  data/
    types.ts           domain model (maps to future database tables)
    api.ts             all reads and writes; swap this file for Supabase
    seed.ts            demo gym, members, exercises, plans, posts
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
- To show a translated error, throw `new AppError('errors.someKey')` from `api.ts`.
- Add every new UI string to both `en.ts` and `my.ts`. TypeScript fails the build if `my.ts` is missing a key.
- Burmese translations should be reviewed by a native speaker before launch.
