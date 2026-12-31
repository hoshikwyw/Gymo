// Tests for the push sender, with a fake Google and a fake database. Run with `npm run test:push`
// (Node runs the TypeScript directly).
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { buildMessage, formatDay, formatTime, KINDS, MY_KINDS } from './messages.ts';
import { run } from './send.ts';

test('every kind has words in English and Burmese', () => {
  assert.deepEqual([...MY_KINDS].sort(), [...KINDS].sort());
  const data = { title: 'Closed on Thingyan', name: 'Ma Thiri', date: '2027-01-12', time: '18:00', months: 3, reason: 'Wrong amount', coach: 'Ko Zaw', left: 7, ending: 2, ended: 1, path: '/member/me' };
  for (const kind of KINDS) {
    for (const lang of ['en', 'my']) {
      const m = buildMessage({ kind, data, lang });
      assert.ok(m?.title && m.body, `${kind} ${lang}`);
      // owedPaid is about what a member owes their own gym (shown in Ks on their Me tab too), never the Gymo plan.
      if (kind !== 'owedPaid') {
        assert.doesNotMatch(`${m.title} ${m.body}`, /\bpay|ပေးချေ|Ks\b|ကျပ်|undefined|NaN/i, `${kind} ${lang} has no pay wording`);
      }
      assert.doesNotMatch(`${m.title} ${m.body}`, /undefined|NaN/, `${kind} ${lang} has no missing values`);
    }
  }
});

test('dates are written as in the app', () => {
  assert.equal(formatDay('2027-01-12', 'en'), '12 Jan 2027');
  assert.equal(formatDay('2026-12-05', 'my'), '5 ဒီဇင်ဘာ 2026');
  assert.equal(formatDay('soon', 'en'), '');
  assert.match(buildMessage({ kind: 'renewed', data: { date: '2027-03-01' }, lang: 'en' })!.body, /1 Mar 2027/);
  assert.equal(formatTime('18:00', 'en'), '6:00 PM');
  assert.equal(formatTime('06:30', 'my'), 'မနက် 6:30');
  assert.equal(buildMessage({ kind: 'classSpot', data: { name: 'Yoga', date: '2027-01-12', time: '18:00', path: '/member/today' }, lang: 'en' })!.body,
    'A spot opened in Yoga on 12 Jan 2027 at 6:00 PM. You\'re booked.');
});

test('a training session says who and how many are left', () => {
  const body = (data: Record<string, unknown>) => buildMessage({ kind: 'ptSession', data, lang: 'en' })!.body;
  assert.equal(body({ coach: 'Ko Zaw', left: 1 }), 'Your session with Ko Zaw is ticked off. 1 session left.');
  assert.equal(body({ coach: '', left: 0 }), 'Your training session is ticked off. That was the last one in your pack.');
});

test('a member not coming lately is asked back by their gym', () => {
  const m = buildMessage({ kind: 'missYou', data: { gym: 'Power House Gym', path: '/member/today' }, lang: 'en' })!;
  assert.equal(m.body, 'Power House Gym has not seen you for a while. Your membership is still running: come and train this week!');
  assert.equal(m.path, '/member/today');
});

test('a check-in from another phone tells the desk whose account it was', () => {
  const m = buildMessage({ kind: 'sharedPhone', data: { name: 'Ko Htet', path: '/owner/dashboard/sharing' }, lang: 'en' })!;
  assert.equal(m.title, 'Another phone');
  assert.equal(m.body, 'Ko Htet checked in from a different phone than usual. Check it is really them.');
  assert.equal(m.path, '/owner/dashboard/sharing');
});

test('a front-desk action to check says who and what, never how much', () => {
  const m = buildMessage({ kind: 'deskCheck', data: { name: 'Ma Hnin', what: 'lowPrice', path: '/owner/dashboard/activity' }, lang: 'en' })!;
  assert.equal(m.title, 'Check this');
  assert.equal(m.body, 'Ma Hnin sold a membership for less than its price. Open to see.');
  assert.equal(m.path, '/owner/dashboard/activity');
  assert.equal(buildMessage({ kind: 'deskCheck', data: { name: 'Ma Hnin', what: 'saleUndone' }, lang: 'my' })!.body,
    'Ma Hnin က ဆိုင်အရောင်းတစ်ခုကို ပြန်ဖျက်ခဲ့သည်။ ဖွင့်ကြည့်ပါ။');
});

test('a cash count that does not match says who and where, never how much', () => {
  const m = buildMessage({ kind: 'cashShort', data: { name: 'Ma Hnin', branch: 'Sanchaung', path: '/owner/dashboard/cash' }, lang: 'en' })!;
  assert.equal(m.body, 'Ma Hnin closed the cash at Sanchaung and the count was less than expected. Open to see.');
  assert.equal(m.path, '/owner/dashboard/cash');
  assert.equal(buildMessage({ kind: 'cashOver', data: { name: 'Ma Hnin' }, lang: 'en' })!.body,
    'Ma Hnin closed the cash and the count was more than expected. Open to see.');
});

test('low stock says what and how many are left', () => {
  const body = (left: number) => buildMessage({ kind: 'lowStock', data: { name: 'Water', left, path: '/owner/dashboard/shop' }, lang: 'en' })!;
  assert.equal(body(3).body, 'Water: 3 left in the shop.');
  assert.equal(body(0).title, 'Sold out');
});

test('a renewal with part left says what is owed; a payment toward it says what is left', () => {
  assert.equal(buildMessage({ kind: 'renewed', data: { date: '2027-02-10', owed: 20000, path: '/member/me' }, lang: 'en' })!.body,
    'Your membership now runs until 10 Feb 2027. You still owe 20,000 Ks.');
  assert.equal(buildMessage({ kind: 'renewed', data: { date: '2027-02-10', path: '/member/me' }, lang: 'en' })!.body,
    'Your membership now runs until 10 Feb 2027.');
  assert.equal(buildMessage({ kind: 'owedPaid', data: { amount: 5000, left: 15000, path: '/member/me' }, lang: 'en' })!.body,
    '5,000 Ks received. You still owe 15,000 Ks.');
  assert.equal(buildMessage({ kind: 'owedPaid', data: { amount: 15000, left: 0, path: '/member/me' }, lang: 'my' })!.body,
    '15,000 ကျပ် လက်ခံရရှိပါပြီ။ ပေးရန် ကျန်ငွေ မရှိတော့ပါ။ ကျေးဇူးတင်ပါသည်။');
});

test('a celebration greets the birthday (with the gift), the visits or the years', () => {
  const msg = (data: Record<string, unknown>) => buildMessage({ kind: 'celebration', data: { gym: 'Stronger', path: '/member/today', ...data }, lang: 'en' })!;
  assert.equal(msg({ kind: 'birthday', value: 2026, days: 7 }).body, 'Everyone at Stronger wishes you a happy birthday. 7 free days were added to your membership as a gift.');
  assert.equal(msg({ kind: 'birthday', value: 2026, days: 0 }).body, 'Everyone at Stronger wishes you a happy birthday.');
  assert.equal(msg({ kind: 'visits', value: 100 }).title, '100 visits!');
  assert.equal(msg({ kind: 'anniversary', value: 1 }).title, '1 year with us');
});

test('a referral reward says who joined and how many days', () => {
  assert.equal(buildMessage({ kind: 'referralReward', data: { name: 'Ma Su', days: 7, path: '/member/me' }, lang: 'en' })!.body,
    'Ma Su joined the gym with your invite. 7 free days were added to your membership.');
});

test('the front-desk summary counts, and says nothing when there is nothing', () => {
  assert.equal(buildMessage({ kind: 'deskSummary', data: { ending: 1, ended: 0 }, lang: 'en' })!.body, '1 membership ends this week.');
  assert.equal(buildMessage({ kind: 'deskSummary', data: { ending: 3, ended: 2 }, lang: 'en' })!.body,
    '3 memberships end this week, 2 ended yesterday.');
  assert.equal(buildMessage({ kind: 'deskSummary', data: { ending: 0, ended: 0 }, lang: 'en' }), null);
});

test('unknown kinds are skipped, unknown languages fall back to English, odd paths open Home', () => {
  assert.equal(buildMessage({ kind: 'somethingNew', data: {}, lang: 'en' }), null);
  assert.equal(buildMessage({ kind: 'endsToday', data: {}, lang: 'fr' })!.title, 'Last day today');
  assert.equal(buildMessage({ kind: 'endsToday', data: { path: 'https://evil.example' }, lang: 'en' })!.path, '/');
  assert.equal(buildMessage({ kind: 'announcement', data: { title: '  Open \n late  ' }, lang: 'en' })!.body, 'Open late');
});

// ---------------------------------------------------------------- the whole run
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const serviceAccount = JSON.stringify({
  project_id: 'gymo-test',
  client_email: 'push@gymo-test.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});

function fakeWorld(rows: object[]) {
  const calls: { url: string; body: string; headers: Record<string, string> }[] = [];
  let queue = [...rows];
  const fetcher = (async (url: string, init: RequestInit) => {
    const body = String(init.body ?? '');
    calls.push({ url, body, headers: init.headers as Record<string, string> });
    if (url.endsWith('/rpc/push_take')) {
      const { max_rows } = JSON.parse(body);
      const taken = queue.slice(0, max_rows);
      queue = queue.slice(max_rows);
      return Response.json(taken);
    }
    if (url.endsWith('/rpc/push_forget')) return new Response(null, { status: 204 });
    if (url === 'https://oauth2.googleapis.com/token') {
      const assertion = new URLSearchParams(body).get('assertion')!;
      const [h, c, s] = assertion.split('.');
      const ok = createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s, 'base64url'));
      const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
      if (!ok || claims.scope !== 'https://www.googleapis.com/auth/firebase.messaging') return new Response('no', { status: 400 });
      return Response.json({ access_token: 'google-access-token' });
    }
    if (url === 'https://fcm.googleapis.com/v1/projects/gymo-test/messages:send') {
      const token = JSON.parse(body).message.token;
      if (token === 'dead-token') {
        return Response.json({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
      }
      if (token === 'flaky-token') return Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 });
      return Response.json({ name: 'projects/gymo-test/messages/1' });
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;
  return { fetcher, calls };
}

const env = { supabaseUrl: 'https://db.example', serviceKey: 'service-key', serviceAccount };
const row = (token: string, kind = 'endsToday', lang = 'en') => ({ kind, data: { path: '/member/me' }, token, platform: 'android', lang });

test('sends each row, signs in to Google once, and forgets dead tokens', async () => {
  const { fetcher, calls } = fakeWorld([row('good-token'), row('dead-token'), row('flaky-token', 'endsToday', 'my'), row('good-token', 'nope')]);
  const summary = await run(env, fetcher);
  assert.deepEqual(summary, { taken: 4, sent: 1, failed: 1, dead: 1, skipped: 1 });
  assert.equal(calls.filter((c) => c.url.includes('oauth2')).length, 1);

  const sent = calls.find((c) => c.url.includes('messages:send') && c.body.includes('good-token'))!;
  assert.equal(sent.headers.Authorization, 'Bearer google-access-token');
  const message = JSON.parse(sent.body).message;
  assert.deepEqual(message.notification, { title: 'Last day today', body: 'Today is the last day of your membership.' });
  assert.deepEqual(message.data, { path: '/member/me' });
  assert.equal(message.android.notification.channel_id, 'gymo');

  const forget = calls.find((c) => c.url.endsWith('/rpc/push_forget'))!;
  assert.deepEqual(JSON.parse(forget.body), { tokens: ['dead-token'] });
  assert.equal(calls.find((c) => c.url.endsWith('/rpc/push_take'))!.headers.apikey, 'service-key');
});

test('takes the queue in batches until it is empty', async () => {
  const { fetcher, calls } = fakeWorld(Array.from({ length: 1200 }, (_, i) => row(`token-${i}`)));
  const summary = await run(env, fetcher);
  assert.equal(summary.taken, 1200);
  assert.equal(summary.sent, 1200);
  assert.equal(calls.filter((c) => c.url.endsWith('/rpc/push_take')).length, 3);
});

test('without a Firebase service account, rows are taken and dropped, and nothing goes to Google', async () => {
  const { fetcher, calls } = fakeWorld([row('good-token')]);
  const summary = await run({ ...env, serviceAccount: undefined }, fetcher);
  assert.deepEqual(summary, { taken: 1, sent: 0, failed: 0, dead: 0, skipped: 1 });
  assert.ok(!calls.some((c) => c.url.includes('google')));
});

test('a database error stops the run', async () => {
  const fetcher = (async () => new Response('permission denied', { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(run(env, fetcher), /push_take failed \(401\)/);
});
