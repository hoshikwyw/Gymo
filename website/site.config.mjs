/**
 * Settings for the Gymo website (npm run website). Change these before publishing it.
 * Empty values are left out of the page (for example no Play Store badge until the app is listed).
 */
export default {
  /** Where the website itself lives, for search engines and link previews. No trailing slash. */
  siteUrl: 'https://gymo.app',
  /** The web app (npm run build). "Start free" opens its sign-up: <appUrl>/welcome?mode=create */
  appUrl: 'https://app.gymo.app',
  /** Gymo's phone for questions and sales, shown with Call and Viber buttons. Same as the admin console's support phone. */
  supportPhone: '',
  /** Gymo's Facebook page, if any. */
  facebookUrl: '',
  /** Google Play listing, once the app is published (part 6). */
  playStoreUrl: '',
  /** Prices in Ks a month. Keep in step with public.subscription_plans in the database. */
  plans: [
    { id: 'starter', price: 30000, members: 100 },
    { id: 'growth', price: 60000, members: 300, popular: true },
    { id: 'multi', price: 120000, members: null },
  ],
  trialDays: 30,
  graceDays: 7,
};
