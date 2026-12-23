/**
 * One run of the sender: take queued notifications from the database, put them into words and send
 * them, then forget tokens Firebase says are dead. index.ts calls it; the tests call it with a fake fetch.
 */
import { accessToken, sendOne, type SendResult, type ServiceAccount } from './fcm.ts';
import { buildMessage } from './messages.ts';

export interface Env {
  supabaseUrl: string;
  /** The service key: only it may call push_take and push_forget. */
  serviceKey: string;
  /** The Firebase service account, as JSON. Without it, rows are taken and dropped (logged). */
  serviceAccount?: string;
}

export interface Summary {
  taken: number;
  sent: number;
  failed: number;
  dead: number;
  skipped: number;
}

interface Row {
  kind: string;
  data: Record<string, unknown>;
  token: string;
  platform: string;
  lang: string;
}

const BATCH = 500;
/** At most this many batches per run; the rest waits for the next minute. */
const MAX_BATCHES = 10;
const AT_ONCE = 20;

export async function run(env: Env, fetcher: typeof fetch = fetch): Promise<Summary> {
  const rpc = async (name: string, args: unknown) => {
    const res = await fetcher(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}` },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`${name} failed (${res.status}): ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };

  const sa: ServiceAccount | null = env.serviceAccount ? JSON.parse(env.serviceAccount) : null;
  let token: string | null = null;
  const summary: Summary = { taken: 0, sent: 0, failed: 0, dead: 0, skipped: 0 };

  for (let i = 0; i < MAX_BATCHES; i++) {
    const rows = ((await rpc('push_take', { max_rows: BATCH })) ?? []) as Row[];
    if (!rows.length) break;
    summary.taken += rows.length;

    const pushes = rows.flatMap((r) => {
      const m = buildMessage(r);
      if (!m) summary.skipped++;
      return m ? [{ ...m, token: r.token }] : [];
    });
    if (!sa) {
      summary.skipped += pushes.length;
      continue;
    }
    token ??= await accessToken(sa, fetcher);

    const dead: string[] = [];
    for (let j = 0; j < pushes.length; j += AT_ONCE) {
      const results: SendResult[] = await Promise.all(pushes.slice(j, j + AT_ONCE).map((p) =>
        sendOne(sa, token as string, p, fetcher).catch((): SendResult => 'failed')));
      results.forEach((r, k) => {
        summary[r === 'sent' ? 'sent' : r === 'dead' ? 'dead' : 'failed']++;
        if (r === 'dead') dead.push(pushes[j + k].token);
      });
    }
    if (dead.length) await rpc('push_forget', { tokens: dead });
    if (rows.length < BATCH) break;
  }
  return summary;
}
