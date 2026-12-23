/** The app version from package.json, set by vite.config.ts. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** "staging" for the test project (shows a TEST badge); unset for the live app. */
  readonly VITE_APP_ENV?: string;
  /** Sentry project DSN for crash reports; unset turns them off. */
  readonly VITE_SENTRY_DSN?: string;
  /** "true" makes a web build behave like the store apps (no Gymo plan payments), for testing. */
  readonly VITE_STORE_RULES?: string;
  /** 'true' when android/app/google-services.json exists at build time (vite.config.ts): push notifications work. */
  readonly VITE_PUSH_ANDROID?: string;
}
