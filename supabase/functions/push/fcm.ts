/**
 * Sending through Firebase Cloud Messaging (the HTTP v1 API), with a Firebase service account.
 * Plain fetch and WebCrypto, so it runs in the Edge Function (Deno) and in the tests (Node).
 */
export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface Push {
  token: string;
  title: string;
  body: string;
  path: string;
}

export type SendResult = 'sent' | 'dead' | 'failed';

const b64url = (bytes: Uint8Array | string) => {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let s = '';
  for (const b of raw) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

/** A one-hour access token for sending, from Google's token endpoint. */
export async function accessToken(sa: ServiceAccount, fetcher: typeof fetch = fetch): Promise<string> {
  const aud = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud,
    iat: now,
    exp: now + 3600,
  }))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetcher(aud, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${b64url(signature)}`,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(`Google refused the service account (${res.status}).`);
  return json.access_token;
}

/** Sends one notification. 'dead': the token no longer works and should be forgotten. */
export async function sendOne(sa: ServiceAccount, token: string, push: Push, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const res = await fetcher(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      message: {
        token: push.token,
        notification: { title: push.title, body: push.body },
        data: { path: push.path },
        android: {
          priority: 'high',
          notification: { channel_id: 'gymo', icon: 'ic_stat_gymo', color: '#FF5A1F' },
        },
      },
    }),
  });
  if (res.ok) return 'sent';
  const json = await res.json().catch(() => ({}));
  const error = json?.error ?? {};
  const codes: string[] = (error.details ?? []).map((d: { errorCode?: string }) => d.errorCode).filter(Boolean);
  // UNREGISTERED: the app was removed or its data cleared. A malformed token is just as dead.
  if (res.status === 404 || codes.includes('UNREGISTERED')
      || (error.status === 'INVALID_ARGUMENT' && /registration token/i.test(error.message ?? ''))) {
    return 'dead';
  }
  return 'failed';
}
