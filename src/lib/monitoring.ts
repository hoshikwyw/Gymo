/**
 * Crash and error reports, sent to Sentry (https://sentry.io) so we hear about bugs that people hit.
 *
 * - Only on when VITE_SENTRY_DSN is set (.env.production.local / .env.staging.local). The offline
 *   demo and local development never send anything.
 * - Sentry's code loads after the app has started, as its own file, so it does not slow the first screen.
 * - No personal data: no user id, name, phone number or email. Phone-like numbers, emails and
 *   web addresses' query parts are removed from every report before it leaves the phone.
 *   The privacy policy (src/legal/content.ts) describes this; keep the two in step.
 */
import { Capacitor } from '@capacitor/core';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import { AppError } from '../data/errors';
import { useSession } from '../store/session';

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

/** "production", "staging" (the test project) or "development". */
export const appEnv: string =
  (import.meta.env.VITE_APP_ENV as string | undefined) || (import.meta.env.DEV ? 'development' : 'production');

export const appVersion: string = __APP_VERSION__;

type Sentry = typeof import('./sentry');
let sentry: Sentry | null = null;
/** Errors reported before Sentry finished loading; sent once it has. */
const early: unknown[] = [];

/** Removes things that could identify a person from a piece of text. */
export function scrubText(text: string): string {
  return text
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '[email]')
    // Phone numbers and other long numbers (7+ digits, with or without spaces, dashes or a +).
    .replace(/\+?\d(?:[\s-]?\d){6,}/g, '[number]')
    // Database errors quote the values they refused: Key (phone)=(959…).
    .replace(/=\([^)]*\)/g, '=(…)');
}

/** Keeps a web address's path but drops its query and hash, where searches and filters (names, phones) go. */
const scrubUrl = (url: string) => scrubText(url.split(/[?#]/)[0]);

function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  // What people type is never recorded, nor what the app logs (it can hold names, which cannot be
  // told apart from other words).
  if (b.category === 'ui.input' || b.category === 'console') return null;
  const crumb = { ...b };
  if (crumb.message) {
    // Tap breadcrumbs describe the element: drop its attributes, where labels such as "Call Ma Hla" sit.
    crumb.message = scrubText(crumb.category === 'ui.click' ? crumb.message.replace(/\[[^\]]*\]/g, '') : crumb.message);
  }
  if (crumb.data) {
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(crumb.data)) {
      data[k] = typeof v === 'string' ? (/url|from|to/i.test(k) ? scrubUrl(v) : scrubText(v)) : v;
    }
    crumb.data = data;
  }
  return crumb;
}

/** Sentry calls this for every report before sending it. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.extra;
  delete event.server_name;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
  }
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubText(ex.value);
    for (const frame of ex.stacktrace?.frames ?? []) {
      // Local variables are never collected in the browser SDK; make sure.
      delete frame.vars;
      if (frame.abs_path) frame.abs_path = scrubUrl(frame.abs_path);
    }
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter((b): b is Breadcrumb => b !== null);
  }
  // The role (owner, staff, member) helps find which screens broke, and is not personal.
  const role = useSession.getState().role;
  event.tags = { ...event.tags, role: role ?? 'logged-out' };
  return event;
}

/** Starts crash reporting, if a DSN is set. Called once from main.tsx. */
export async function setupMonitoring() {
  if (!dsn) return;
  try {
    const S = await import('./sentry');
    S.init({
      dsn,
      environment: appEnv,
      release: `gymo@${appVersion}`,
      // Collect nothing about the person or their requests: no user, cookies, headers, bodies or queries.
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
        databaseQueryData: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
        queues: false,
      },
      // Do not change error messages the app itself reads.
      enhanceFetchErrorMessages: 'report-only',
      // Errors only: no performance tracing and no screen recordings.
      tracesSampleRate: 0,
      maxBreadcrumbs: 40,
      initialScope: { tags: { platform: Capacitor.getPlatform() } },
      // Lost connections are everyday events in Myanmar, not bugs.
      ignoreErrors: [/Failed to fetch(?! dynamically)/, /^(TypeError: )?Load failed/, /NetworkError when attempting/, /AbortError/],
      beforeBreadcrumb: (b) => scrubBreadcrumb(b),
      beforeSend: (event, hint) => {
        // Expected problems ("already checked in", wrong password…) are shown to people, not bugs.
        if (hint.originalException instanceof AppError) return null;
        return scrubEvent(event);
      },
    });
    sentry = S;
    for (const e of early.splice(0)) S.captureException(e);
  } catch {
    // No connection when the report code was needed, or it was blocked: the app works without it.
  }
}

/** Reports an unexpected error (not an AppError) caught by the app itself, such as a crashed screen. */
export function reportError(error: unknown) {
  if (!dsn || error instanceof AppError) return;
  if (sentry) sentry.captureException(error);
  else if (early.length < 10) early.push(error);
}
