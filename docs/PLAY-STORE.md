# Publishing Gymo on Google Play

How to put the Android app on Google Play and release updates. Set up the live service first
([PRODUCTION.md](PRODUCTION.md)): the app talks to the live Supabase project.

The app is `com.gymo.app`. That name is permanent once the app is on Play.

## Launch checklist

- [ ] An upload key, backed up in two places ([1](#1-the-upload-key))
- [ ] Java 21 on this computer ([2](#2-java-21))
- [ ] A Google Play developer account, identity checked ([3](#3-the-developer-account))
- [ ] The app created in Play Console, with Play App Signing ([4](#4-create-the-app))
- [ ] Store listing, graphics and every App content form filled in ([5](#5-store-listing), [6](#6-app-content))
- [ ] A review gym on live, with its login given to Google ([7](#7-a-login-for-googles-reviewers))
- [ ] A closed test with at least 12 testers for 14 days in a row ([8](#8-closed-test-12-testers-14-days))
- [ ] Production access granted, then a staged rollout ([9](#9-production))
- [ ] `playStoreUrl` set in `website/site.config.mjs`, and the website published again

## Paying for the Gymo plan stays out of the phone apps

Google Play's rules: software a business subscribes to, bought inside an app, must use Google Play's
billing. An app may not take another kind of payment for it, or point people to another way to pay.
(Memberships the gyms sell are fine: those pay for a real-world service, the gym itself. That is why
members may renew in the app: they pay the gym's own wallet accounts and send the screenshot.)

So the phone apps (`storeRules` in `src/native.ts`) show the gym's Gymo plan, its status, its end
date and the member count, and a Call / Viber button for the Gymo team. They show no prices, wallet
accounts, screenshots or payment history, and never mention where to pay. Owners pay from Gymo in a
browser (the web app), or in person. The test `e2e/store/plan-status-only.mjs` checks this.

Keep it this way in the store listing and screenshots too: no prices, no "pay in the web app".

## 1. The upload key

Android apps are signed. You sign each upload with your **upload key**; Google then signs the app
for phones with its own key (Play App Signing). If you lose the upload key, Google can reset it, but
that takes days, so back it up.

```sh
keytool -genkeypair -v -keystore android/upload-key.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password and your name and city (these go into the certificate). Then create
`android/keystore.properties`:

```properties
storeFile=../upload-key.jks
storePassword=the password
keyAlias=upload
keyPassword=the password
```

`storeFile` is relative to `android/app`. Git ignores `keystore.properties`, `*.jks` and `*.keystore`:
never commit them or send them to anyone. Keep the `.jks` file and both passwords in your password
manager and in one more safe place. A key kept elsewhere also works: point
`GYMO_KEYSTORE_PROPERTIES` at its properties file.

## 2. Java 21

Capacitor 9 needs Java 21 or newer. Install a JDK 21 (for example Temurin 21) and set `JAVA_HOME`
to it, or put its `bin` first on your `PATH`. The release script checks this.

## 3. The developer account

At [play.google.com/console](https://play.google.com/console), sign up as a **personal** account
(25 US dollars, once). Google checks your identity with an ID card and your phone. Myanmar is
supported. Use an email you will keep for years: it owns the app.

A new personal account has to run a closed test before the app can go to everyone
([8](#8-closed-test-12-testers-14-days)), so start early.

## 4. Create the app

Play Console → Create app: name **Gymo**, default language English (United States), App, Free.
Accept the declarations. Then Setup → App signing: keep **Play App Signing** on (the default for new
apps).

## 5. Store listing

The words and pictures are in `play-store/metadata/android/` for English (`en-US`) and Burmese
(`my-MM`), in the folder layout Play's upload tools (fastlane supply) use:

| File | Play Console field | Limit |
| --- | --- | --- |
| `title.txt` | App name | 30 characters |
| `short_description.txt` | Short description | 80 |
| `full_description.txt` | Full description | 4000 |
| `changelogs/<versionCode>.txt` | Release notes | 500 |
| `images/icon.png` | App icon, 512 × 512 | |
| `images/featureGraphic.jpg` | Feature graphic, 1024 × 500 | |
| `images/phoneScreenshots/*.jpg` | Phone screenshots, 1080 × 1920 | 2 to 8 |

Main store listing: paste the English text and upload the pictures. Then Translations → add
Burmese (my-MM) and paste the Burmese ones. Have a native speaker check the Burmese first.

After the app's look changes, draw the pictures again with `npm run play:assets`. It builds the demo
the way the phone apps are built and photographs it, so no real person is shown.

Also on the store listing: category **Health & Fitness** (or Business), the support email and the
website `https://gymo.app`.

## 6. App content

Play Console → Policy → App content. Answer each form:

- **Privacy policy:** `https://app.gymo.app/privacy`
- **App access:** some parts need a login: give the review login ([7](#7-a-login-for-googles-reviewers)).
- **Ads:** no ads.
- **Content rating:** fill in the questionnaire. Gymo has posts and comments people write
  (user-generated content, which the owner can remove) and no violence, gambling or similar.
- **Target audience:** 13 and over (the privacy policy says Gymo is not for children under 13). Don't
  tick any group under 13.
- **Health apps:** Gymo is a fitness app (workouts, weight, progress photos). It is not a medical app.
- **Financial features:** none. The app records payments gyms receive; it does not move money.
- **Data safety:** what Gymo collects. Everything is sent encrypted (HTTPS), nothing is sold or
  shared with others, and people can ask for deletion.

  | Data type | Why | Notes |
  | --- | --- | --- |
  | Name, phone number | Account, App functionality | Required to use the app |
  | Photos | App functionality | Profile, progress and payment screenshot photos, optional |
  | Health and fitness | App functionality | Weight, workouts, check-ins, optional |
  | Purchase history | App functionality | Memberships members paid to their gym |
  | Other user-generated content | App functionality | Posts, comments, announcements |
  | Device or other IDs | App functionality | The push token, only with notifications on |
  | Crash logs, diagnostics | Analytics | Sentry, with personal details removed |

- **Account deletion:** people can delete their account in the app (Settings), and on the web at
  `https://app.gymo.app/delete-account`. Give that address.

## 7. A login for Google's reviewers

Google's reviewers open the app to check it. On **live**, create a review gym that isn't a real
gym (for example "Gymo Review Gym") with an owner login, a few made-up members and a front-desk
staff login. Give the owner's phone number and password under App content → App access, with a
note: "Log in with this phone number and password. Members join a gym with its code: XXXX."

Keep the review gym's plan paid (or on trial) so it is never read-only.

## 8. Closed test: 12 testers, 14 days

A personal account made after November 2023 must run a closed test with **at least 12 testers who
stay opted in for 14 days in a row** before it can apply for production.

1. The gym owners from the interviews are the best testers, with their staff. Collect the Gmail
   address each uses on their Android phone.
2. Testing → Closed testing → Create track. Add the testers as an email list. Copy the opt-in link
   and send it to them (Viber works): each opens it, taps **Become a tester**, then installs Gymo
   from Play.
3. Upload the first build ([Releasing](#releasing-a-build)) to this track and send it for review.
4. Ask the testers to really use it for the two weeks: add members, record payments, check in.
   Write down what they say; Google asks about it.
5. After 14 days, Dashboard → **Apply for production**. Google asks what the testers did and what
   changed. It answers within about a week.

Count a few extra testers: anyone who opts out before day 14 doesn't count.

## 9. Production

Once production access is granted: Production → Create release → choose the build already tested
(Promote release) or a new one. Countries: Myanmar (add others later). Start with a **staged
rollout** of 20%, watch Sentry and the Play Console's crash page for a day or two, then raise it to
100%.

Then set `playStoreUrl` in `website/site.config.mjs` to
`https://play.google.com/store/apps/details?id=com.gymo.app` and publish the website again.

## Releasing a build

1. Raise the version: `npm version patch --no-git-tag-version` (or `minor`), then commit it yourself.
   The Android version code comes from it (`1.2.3` → 10203), and Play refuses a code it has already seen.
2. Add `play-store/metadata/android/<language>/changelogs/<versionCode>.txt` in both languages.
3. Run `npm run android:release`. It checks the key, Java and the live settings, builds the web app
   with `.env.production.local`, copies it into the Android project and builds a signed **AAB**
   (`android/app/build/outputs/bundle/release/app-release.aab`), then checks the signature.
   Add `-- --apk` for an APK too, to install on a phone directly.
4. Install the APK on a real phone first and try a login, a check-in and a photo.
5. Play Console → the track → Create release → upload the AAB, paste the release notes, review and
   roll out.

Database changes go out before the app (see [Releasing a change](PRODUCTION.md#releasing-a-change)):
phones update slowly, so the live database must keep working with the version already on them.
