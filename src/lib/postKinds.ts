import type { PostKind } from '../data/types';
import { chat, flag, meal, trendUp } from './icons';

export const POST_KINDS: PostKind[] = ['food', 'progress', 'goal', 'general'];

/** One outline icon per post type, shown next to its name (instead of emoji, which differ per phone). */
export const KIND_ICONS: Record<PostKind, string> = {
  food: meal,
  progress: trendUp,
  goal: flag,
  general: chat,
};
