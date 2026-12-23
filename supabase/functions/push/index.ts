/**
 * The "push" Edge Function: sends the queued push notifications. pg_cron calls it every minute while
 * the queue has rows (private.send_queued_pushes()), with the shared secret in the x-push-secret header.
 *
 * Secrets (docs/PRODUCTION.md, "Push notifications"):
 *   PUSH_SECRET            the same random string as the push_secret in Vault
 *   FCM_SERVICE_ACCOUNT    the Firebase service account JSON
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set by Supabase.
 */
import { run } from './send.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('Not allowed', { status: 401 });
  try {
    const summary = await run({
      supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
      serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      serviceAccount: Deno.env.get('FCM_SERVICE_ACCOUNT') || undefined,
    });
    if (summary.taken) console.log(JSON.stringify(summary));
    return Response.json(summary);
  } catch (e) {
    console.error(e);
    return new Response('Failed', { status: 500 });
  }
});
