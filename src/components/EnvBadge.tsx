import { appEnv } from '../lib/monitoring';

/** A small "TEST" badge on every screen of the test (staging) app, so nobody mistakes it for the live one. */
export default function EnvBadge() {
  if (appEnv !== 'staging') return null;
  return <div className="env-badge" aria-hidden="true">TEST</div>;
}
