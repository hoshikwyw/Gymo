/**
 * Notifications page: who sent each notification and its words. The words are the push notification's
 * own (supabase/functions/push/messages.ts), so the page and the phone always say the same thing.
 */
import { buildMessage } from '../../supabase/functions/push/messages';
import type { AppNotification } from '../data/types';

/** Kinds the Gymo platform sends; all the others come from the person's gym. */
const GYMO_KINDS = new Set(['gymoMessage', 'planEnds', 'planLocks']);

export const senderOf = (kind: string): AppNotification['sender'] => (GYMO_KINDS.has(kind) ? 'gymo' : 'gym');

export type NotificationFilter = 'all' | 'gym' | 'gymo';
export const NOTIFICATION_FILTERS: NotificationFilter[] = ['all', 'gym', 'gymo'];

export interface NotificationWords {
  title: string;
  body: string;
  /** The screen a tap opens, or null to stay on the page. */
  path: string | null;
}

/**
 * The title, text and screen of a notification, in this language; null for a kind this version of
 * the app does not know. An announcement shows its own title and text.
 */
export function notificationWords(n: AppNotification, lang: string, here = ''): NotificationWords | null {
  const made = n.kind === 'announcement'
    ? { title: String(n.data.title ?? ''), body: String(n.data.body ?? ''), path: String(n.data.path ?? '') }
    : buildMessage({ kind: n.kind, data: n.data, lang });
  if (!made || !made.title) return null;
  const path = made.path.startsWith('/') && made.path !== '/' && made.path !== here ? made.path : null;
  return { title: made.title, body: made.body, path };
}

export const unreadCount = (list: AppNotification[] | undefined) => (list ?? []).filter((n) => !n.readAt).length;
