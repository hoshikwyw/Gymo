/** Member feedback: the owner's average rating and what is still to answer. */
import type { Feedback, FeedbackKind } from '../data/types';

export const FEEDBACK_KINDS: FeedbackKind[] = ['suggestion', 'complaint', 'praise'];

/** How far back the average rating looks. */
export const RATING_DAYS = 90;

export const unanswered = (list: Feedback[]) => list.filter((f) => !f.repliedAt);

/** The average stars (one decimal), how many ratings and how many of each star, over the last 90 days. */
export function ratingSummary(list: Feedback[], now = Date.now()) {
  const since = new Date(now - RATING_DAYS * 86_400_000).toISOString();
  const rated = list.filter((f) => f.rating !== null && f.createdAt >= since);
  const counts = [1, 2, 3, 4, 5].map((s) => rated.filter((f) => f.rating === s).length);
  const average = rated.length ? Math.round((rated.reduce((s, f) => s + f.rating!, 0) / rated.length) * 10) / 10 : null;
  return { average, count: rated.length, counts };
}
