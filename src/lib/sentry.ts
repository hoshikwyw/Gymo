/**
 * The only parts of Sentry Gymo uses. monitoring.ts loads this file on demand; importing just these
 * (not the whole package) keeps out screen recording, feedback forms and tracing, which Gymo never turns on.
 */
export { captureException, init } from '@sentry/react';
