# Gymo

**Train together. Grow together.** (အတူကျင့်၊ အတူတိုးတက်)

Gym management app for the Myanmar market, with screens for gym owners and gym members.
It is built as a web app first and packaged for Android and iOS with Capacitor.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
npm run admin    # the Gymo team's admin app: http://localhost:5174
npm run e2e      # browser tests on the demos (needs Google Chrome), see e2e/README.md
```

The admin app (`admin/`) is a separate website for the Gymo team only: confirming plan payments, looking
after gyms, wallet accounts and the support phone. None of it is in the gym app or the phone apps.
`npm run build:admin` builds it into `dist-admin/`; see [docs/PRODUCTION.md](docs/PRODUCTION.md#3-first-admin-support-phone-and-wallets).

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
| `npm run android:release` | Signed release build for Google Play (AAB; `-- --apk` for an APK too), see [docs/PLAY-STORE.md](docs/PLAY-STORE.md) |
| `npm run play:assets` | Redraw the Play Store icon, feature graphic and screenshots in `play-store/` |

- **Android** needs **JDK 21** (Android Studio includes it) and the Android SDK.
  From the command line: `cd android && ./gradlew assembleDebug` (APK in `android/app/build/outputs/apk/debug/`).
- **iOS** builds only on a Mac with Xcode. On Windows, `npx cap sync ios` stops at creating Swift package links
  (Windows blocks symlinks unless Developer Mode is on); running `npx cap sync ios` on the Mac completes it.
- Native behaviour lives in `src/native.ts`: splash screen, status bar, Android back button
  (closes the app on a tab's first screen), and the service worker (web only).
- Push notifications (Android) need Firebase's `android/app/google-services.json` and the `push` Edge Function:
  see [docs/PRODUCTION.md](docs/PRODUCTION.md#push-notifications). Without the file the app never asks for them.
- The phone apps show the Gymo plan's status only, with no prices or paying (store rules); owners pay
  from the web app. See `storeRules` in `src/native.ts`.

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
- Every gym has at least one branch (`branches`); more need the Multi-branch plan. A membership works at every
  branch. Members and staff have a home branch, check-ins and payments record theirs, and each branch has its
  own check-in code. Screens show branch choices only when a gym has two or more.
- A timetable class with spots (`gym_classes.spots`) takes bookings (`class_bookings`): members book the next
  session up to 7 days ahead, a full class has a waiting list, and a cancelled spot goes to the first person
  waiting (with a push). The front desk sees who is coming and books for members. No spots: walk-in.
- Booked members get a push about an hour before the class (`private.queue_class_reminders`, every 5 minutes).
  The front desk marks Came or Missed on the roster (`mark_attendance`); a check-in around the class time marks
  it by itself. The owner's monthly report shows each class's show-ups and who often books and doesn't come
  (`class_report`), and a member's page shows their last 30 days of classes.
- Personal training: the owner lists the packs the gym sells (`pt_packages`, under More); the front desk sells
  one on a member's page with a coach's name (`sell_pt_pack`: a payment for sessions, `payments.pt_sessions`,
  that leaves the membership alone) and ticks sessions off (`use_pt_session`, undo the same day). Members see
  sessions left on Me and get a push after each one; the monthly report shows each coach's sessions and sales
  and the paid sessions still owed (`pt_report`).
- Expenses (owner only): costs by category for the whole gym or a branch (`expenses`), and monthly costs like rent
  and salaries (`recurring_expenses`) that a daily job (`gymo-monthly-expenses`) adds on their day. The monthly
  report shows profit, where the money went and the last six months (`profit_report`); a month downloads as CSV.
- Shop: the owner lists what the front desk sells (`products`: price, stock if counted, when to warn). The desk
  taps items into a sale paid by cash or a wallet (`sell`, `sales`, `sale_items`), also offline through the
  outbox, and can take one back until a cash close counts it (`undo_sale`). Restocking can add its cost as a
  "Shop stock" expense (`restock_product`). Cash sales go into the cash drawer count, sales into profit, and the
  monthly report shows the best sellers (`shop_report`). The owner gets a push when something runs low. Stock is
  kept for the whole gym, not per branch.
- Not coming lately: Home links to paid-up members (not paused) who have not checked in for 10 days or more
  (`missing_members()`; the owner picks 7 to 30 days, `set_missing_days`), longest away first, so the gym can bring
  them back before their membership ends. The owner or desk picks several and sends one SMS, copies the text for
  Viber, or tells those with the app in the app (a `missYou` notification); each is logged (`log_missing`,
  `reminders.kind = 'missing'`) and shown on the member's row. The owner sees how many messaged members came within
  14 days (`missing_report`).
- Stop QR sharing: the check-in QR page also shows a changing QR for a phone or tablet at the desk. Its code changes
  every 30 seconds and works for a minute (`live_checkin_code`, made from a secret in `private.checkin_live_secrets`),
  so a photo of it soon stops working; the owner can turn the printed QR off (`set_checkin_live_only`), and an old
  code gets "This QR has changed". Check-ins send the phone's random id (`src/lib/device.ts`): the first check-in from
  a phone the account has not used in 30 days, while it used another, is marked `new_phone` ("Another phone" on
  today's check-ins) and the owner and desk get a `sharedPhone` notification. Home links to Shared accounts?
  (`shared_accounts()`), where "It's fine" remembers the member's phones (`phones_are_fine`, `known_phones`). After
  checking in, a member can show the desk a pass with their photo and a ticking clock, so a screenshot gives itself away.
- Win back: Home links to the members whose membership ended in the last 90 days (not paused). The desk picks
  several and sends one message from the phone (one SMS to all, or copied for Viber), logged for each
  (`log_winback`, `reminders.kind = 'winback'`). The owner sets a comeback offer (`set_comeback_offer`: % off, Ks off
  or free days, until a date) that goes in the message and that the desk applies when such a member renews
  (`renew_membership(comeback)`: free days are added there, the payment is marked `comeback`). The owner sees how
  many messaged members renewed within 30 days and what they paid (`winback_report`).
- Day passes for walk-ins: the owner sets up to four passes (`gyms.day_pass_options`, `set_day_pass_options`: a name,
  visits, days and price; one visit a day). The front desk sells one to a visitor with their name and, if given, phone
  (`sell_day_pass`: a shop sale with one line and no product, so it is in the cash drawer, profit and Sold today, and
  taking the sale back takes the pass back; the sale is the first visit) and ticks off later visits (`use_day_pass`).
  Both work offline. The owner's report shows passes sold, income, visits and visitors who later became members by
  phone (`day_pass_report`).
- Paying in parts: when the owner allows it (`gyms.allow_owing`, `set_allow_owing`), the desk renews with part of
  the price paid now and the rest owed (`renew_membership(owed)`; the membership runs in full). Payments toward it
  (`pay_owed`, up to what is left, also with the switch off and offline) are their own payment rows pointing at the
  renewal (`payments.pays_off`, no months), so they count in income, the cash drawer and profit. Home and Money owed
  list who owes, the member's page takes a payment and has a payment reminder (`log_reminder(kind => 'owed')`), the
  member sees what they owe on Me and in a push, and the report shows what is owed (`src/lib/owed.ts`).
- Birthdays and milestones: a member's birthday, day and month only (`profiles.birth_month`, `birth_day`), set by the
  member in Edit profile or by the desk on their page. The desk's Celebrate page lists birthdays and anniversaries of the
  first membership payment from 2 days ago to 7 days ahead and visit milestones (50, 100, 250, 500, 1000) reached this
  week (`list_celebrations`, `private.occasions`; the demo mirrors it in `src/lib/celebrations.ts`). Each is greeted
  once (`celebrate`: SMS or Viber from the phone, or in the app only), the member gets a push, and on a birthday the desk
  can add the owner's gift of free days (`gyms.birthday_gift_days`, `set_birthday_gift`). The member sees a birthday
  card on Today and their milestones on Me.
- Locker rental: the owner adds numbered lockers at a branch, by range like 1-20 or A1-A10 (`lockers`, `add_lockers`;
  `remove_locker` deletes one never rented and takes off one that was, never while rented) and sets one monthly rent
  (`gyms.locker_price`, `set_locker_price`). The desk's Lockers page is a grid of free, taken and ending-soon lockers:
  it rents a free one to a member for 1, 3, 6 or 12 months (`rent_locker`, also offline), extends a member's own from
  the day after it ends and takes one back early (`end_locker_rental`, no money back). Each rental keeps its first and
  last day (`locker_rentals`); the rent is a payment with `payments.locker_months` and no membership months, so it
  counts in income, the cash drawer and profit and adds no membership time. The member's page and Me show their
  locker, Home shows how many are free and the report the month's rent (`src/lib/lockers.ts`).
- Family memberships: the owner sets family prices by people (2 to 5) and months (`gyms.family_pricing`,
  `set_family_pricing`). The desk puts members in a family with one payer from a member's page (`families`,
  `profiles.family_id`, changed only by `save_family` and `delete_family`; one family per member) and renews it
  together (`renew_family`, also offline and in parts): one payment by the payer with `payments.family_id` and
  `family_size`, and everyone ends on the same day, months after the latest end among them that is still ahead, so
  nobody loses days (the window says who gets extra days when their ends differ). Everyone gets the renewed push.
  Members see their family on Me (`my_family`); the report shows family renewals (`src/lib/families.ts`).
- Equipment and repairs: the owner lists machines by branch and area, with a service every 1 to 24 months if needed
  (`equipment`, `save_equipment`; `remove_equipment` deletes one never repaired and takes off one that was). The desk
  marks a machine out of order with what is wrong (`report_broken`) and members see it on Today; a repair puts it back
  in order and a service sets its last service day (`log_repair`). Only the owner enters a cost, saved as a repairs
  expense that day; repairs and their costs are the owner's only (`equipment_repairs`). Home counts machines out of
  order and services due within a week (`src/lib/equipment.ts`).
- Attendance leaderboard: members by the days they came this week (from Monday), this month or this year; a day counts
  once however many check-ins (`gym_leaderboard(period)`, `src/lib/leaderboard.ts`). A member sees their place on Today
  and on the board, and can keep their name off it (`profiles.hide_from_leaderboard`, "Show me on the leaderboard").
- Notifications: a bell on every tab opens a page with everything sent to that person, from their gym or from Gymo.
  `private.queue_push` saves each message in `notifications` for everyone with a login (pushes still go only to
  registered phones); the page uses the push's own words (`supabase/functions/push/messages.ts` via
  `src/lib/notifications.ts`). The owner's announcements go to everyone, members or the front desk
  (`announcements.audience`); the Gymo team writes from the admin app's Messages tab (`admin_send_message`,
  `platform_messages`) to gym teams, members or everyone, in one gym or all.
- Profile pictures: tap the avatar on Me, in Edit profile, or (front desk) on a member's page to pick a friendly face
  from the avatar library (8 styles, with colors; skin tones for People) or upload a photo (the middle square, 480 px).
  `profiles.avatar` holds `face:<pack>/<character>:#RRGGBB` or `photo:<path in the photos bucket>`; everyone in the gym
  gets it from `list_gym_people()`, so `UserAvatar` shows it on every screen (`src/lib/avatars.ts`). Styles other than
  the default load only when used.
- How busy is it now: on Today a member sees whether the gym is quiet, not too busy or busy, how many came in the
  last 90 minutes (check-ins and day-pass visits at their branch; counts only, never names) and a chart of the usual
  visits per hour on this day of the week (the last four of them), with the hour it is now marked, the usual busiest
  hour and a quieter time later (`gym_busy()`, `src/lib/busy.ts`). The owner and front desk see the same card on
  Home for the branch in view; the owner can turn it off for members (`gyms.show_busy`, `set_show_busy`).
- Challenges and badges: the owner sets a challenge such as "come 12 days this month" (`add_challenge`, at most 93
  days, with one of five badges) and members are told. On Today a member sees their days so far and the days left; a
  check-in that reaches the goal gives the badge and a notification (`check_ins_award` trigger). Badges show on Me
  and as a count on the leaderboard (not for members who keep their name off it). The owner and front desk see each
  member's days on Home > Challenges; the owner can remove a challenge, which takes its badges away.
- Discounts and promo codes: the owner makes a discount on memberships (a percent or Kyats off) between two days,
  for everyone or only with a code such as NEWYEAR, with an optional limit on uses (`save_discount`). The front desk
  picks one when renewing a member (not with the comeback offer); a member renewing in the app gets the best
  discount without a code at once, or types a code (`check_discount_code`). Each payment keeps the discount and what
  it took off, and the owner sees uses and what each gave on Home > Discounts; stopping one used keeps it in the list.
- Free guest visits: the owner sets free guest visits a month for each member (`gyms.guest_passes`, 0 is off). On
  Today a paid-up member invites a friend by name and phone (`invite_guest`; not a member, not someone who came
  before); the pass lasts 7 days and can be sent or taken back. The front desk sees who is expected on Home >
  Guests and lets them in (`use_guest`): the member is told and the friend is saved as an enquiry "Guest of …" to
  call the next day.
- Member feedback: from Me, a member rates the gym (1 to 5 stars) and sends a suggestion, complaint or praise, with
  their name or without it (`feedback`, `send_feedback`, at most 5 a day). Only the owner reads feedback, since a
  complaint may be about the front desk: `gym_feedback()` leaves out who sent it when the name was left out, and
  there is no table policy for the owner. The owner is told of each one, sees the average stars of the last 90 days
  and what is not answered on Home > Feedback, and replies (`reply_feedback`); the member is told and reads the
  answer on their Feedback page (`src/lib/feedback.ts`).
- Leads and enquiries: the owner and front desk write down people who asked about the gym (walked in, phone call,
  Facebook, Viber, a friend) with a day to call again, on Home > Enquiries (`leads`, `save_lead`; a member's phone is
  refused). Call or Viber from the enquiry, then mark it called with the next day, not interested, or open again
  (`set_lead_status`), or "Add as member", which fills in the new member form. A new member with an enquiry's phone,
  however they joined, marks it joined (a trigger on `profiles`). The page shows who to call today, who is waiting,
  and this month's numbers: how many asked, how many joined and from where (`src/lib/leads.ts`). Each morning at 9 the
  owner and desk get a "Follow up today" notification with the count (`private.queue_lead_followups`, the
  `gymo-lead-followups` cron). Members never see enquiries.
- Gym closed days: the owner marks days the gym is closed (a holiday such as Thingyan, a power cut, repairs; up to 31
  days, not overlapping another closure) on Home > Closed days (`gym_closures`, `add_closure`). Members and the front
  desk are told at once. With "Add these days to memberships" (the default), on the first closed day (or at once for
  days already here) every member whose membership runs into the closure gets the closed days up to their end date,
  minus days they had paused anyway (`private.apply_closure`, run by the `gymo-closures` cron every hour; each
  member's days are kept in `closure_extensions` and they get a "Days added" notification). Removing a closure
  (`remove_closure`) takes back exactly those days. A closure today or within two weeks shows on the member's Today
  and on Home (`src/lib/closures.ts`).
- Staff attendance and salary: front-desk staff clock in on Home by scanning their branch's check-in QR
  (`clock_in`, one open shift at a time; a shift left open from an earlier day is closed as forgotten and counts
  no hours) and clock out (`clock_out`). The owner sets each person's monthly salary and shift start
  (`set_staff_pay`; the day's first clock-in after it counts as late) and sees the month's days, hours and late
  days (`staff_month`). Paying a month's salary (`pay_salary`, once per month) adds a Salary expense at their branch.
- Membership types: besides the gym's own prices by months ("Standard", `gyms.pricing`), the owner adds named
  types with their own prices (`membership_types`: Student, Couple, Morning only). The desk picks the type when
  renewing (`renew_membership(membership_type)`), a member when renewing in the app (`request_renewal`, priced
  from the type), and each payment keeps it (`payments.membership_type_id`). A member's type is that of their latest
  membership payment. A type that was paid for is taken off instead of deleted (`remove_membership_type`). The
  owner sees income by type in the monthly report (`membership_type_report`) and in the payments CSV.
- Bring a friend: every member has a friend code (`profiles.referral_code`) to share; a friend types it when
  joining, or opens `/welcome?mode=join&code=POWER1&ref=K7Q2MP`, or the front desk picks "Brought by" when adding
  them (`referred_by`, changeable with `set_referrer` until 7 days after their first payment). When the friend pays
  for their first membership, the member who brought them gets the owner's free days (`gyms.referral_days`, 0 =
  off) added to their membership once (`referral_rewards`) and a push. Members see it on Me (`my_referrals`), the
  owner in the monthly report (`referral_report`).
- Cash drawer: at the end of a shift the front desk counts the drawer without seeing what it should hold
  (`close_cash`), optionally note by note, entering what was paid out of it (added as expenses) and what is taken
  out. The database works out what should be there: what was left last time plus the cash payments not yet taken
  by a close (`payments.cash_close_id`), minus what was paid out. The desk then sees whether it matched; the owner
  sees the drawer now (`cash_drawer`), every close (`cash_closes`) and the month's short and over, and gets a push
  when a count does not match. The note on a close is for the next shift: whoever opens the drawer next sees it.
- Who did what: a change log only the owner reads (`activity_log`, Home > Who did what), month by month with
  filters for money, days and members and for each person. Triggers write it, so every path is covered, the
  offline desk included: payments (with the real price when a member paid less after any discount), money owed
  paid, undone shop sales and training sessions, pauses, name and phone changes, removed members (with what they
  had paid), password resets, expenses added, changed or deleted, guest visits and cash closes. Members' own
  actions and the system's are not logged. The front desk's risky ones (a lower price, an undone sale or session,
  a changed phone, a changed or deleted expense, a short count) are marked "Check this", and the owner gets a push
  (`deskCheck`).
- Offline front desk: with no internet, check-ins, renewals, training-session ticks and class marks are saved on
  the phone (`src/lib/outbox.ts`, localStorage `gymo-outbox`) and sent by themselves, in order, when it is back.
  Each carries a request id (`request_id` on `check_ins`, `payments`, `pt_sessions`), so a resend records it once,
  and the time it happened (`happened_at`, up to 3 days back). A banner counts what is waiting and lists anything
  the server refused, with the reason. Members, plans and classes the desk has looked at are kept on the phone for
  3 days (`gymo-cache`), so the app opens offline; logging out clears them.
- Members can renew in the app (`renewal_requests`): they pay the gym's price to one of its wallet accounts
  (`gym_pay_to`, set by the owner under More) and send the screenshot and transaction number. The front desk
  confirms it on Home (the membership is extended and the payment recorded) or turns it down with a reason.

## Going live

Phones cannot reach the local Supabase on your computer, so real gyms use hosted projects: a **staging**
(TEST) project to try every change first, and the **production** (live) one. **[docs/PRODUCTION.md](docs/PRODUCTION.md)**
covers the setup step by step: Supabase projects and dashboard settings, the first Gymo admin, crash
reports with Sentry, GitHub checks, hosting, releases, backups and restores.

| Command | What it does |
| --- | --- |
| `npm run check:supabase` | Check the live project in `.env.production.local` (`-- staging` for the test one) |
| `npm run db:push:staging` | Install new migrations on the test project |
| `npm run db:push:production` | Install them on the live project (asks you to confirm) |
| `npm run build:staging` | Build the TEST web app (with a TEST badge) from `.env.staging.local` |
| `npm run build` | Build the live web app from `.env.production.local` |
| `npm run backup` | Copy the live database and all photos to `backups/` (`-- staging` for the test one) |
| `npm run website` | Build the sales website (`website/`) into `website/dist` |

Every push to GitHub runs `.github/workflows/ci.yml`: lint, types, both builds, and the migrations,
security tests and schema lint on a fresh Supabase.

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
| Text size | Standard / Large / Largest, in Settings (`textSize` in the session). `--text-scale` multiplies the type scale in `theme/variables.css`, and the root font size grows Ionic's own rem-based text; with large text, crowded rows put their status or switch under the name |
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
    monitoring.ts      crash reports to Sentry, with personal details removed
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
