import { chatbubbleEllipsesOutline, flagOutline, restaurantOutline, trendingUpOutline } from 'ionicons/icons';
import type { PostKind } from '../data/types';

export const POST_KINDS: PostKind[] = ['food', 'progress', 'goal', 'general'];

/** One outline icon per post type, shown next to its name (instead of emoji, which differ per phone). */
export const KIND_ICONS: Record<PostKind, string> = {
  food: restaurantOutline,
  progress: trendingUpOutline,
  goal: flagOutline,
  general: chatbubbleEllipsesOutline,
};
