/** Live updates: refreshes screens when other people in the gym change shared data. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useSession } from '../store/session';
import { api, type LiveTable } from './api';

/** Which cached queries (see queries.ts) show each table. */
const QUERIES: Record<LiveTable, string[]> = {
  posts: ['posts'],
  comments: ['posts'],
  post_likes: ['posts'],
  announcements: ['announcements'],
  check_ins: ['checkIns', 'myCheckIns', 'leaderboard'],
  notifications: ['notifications'],
};

/** Changes often come in bursts (a post and its first likes), so refreshes wait a moment and run once. */
const BATCH_MS = 400;

export function useLiveUpdates() {
  const gymId = useSession((s) => s.gymId);
  const qc = useQueryClient();

  useEffect(() => {
    if (!gymId) return;
    const stale = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      for (const key of stale) void qc.invalidateQueries({ queryKey: [key] });
      stale.clear();
    };
    const unsubscribe = api.subscribe(gymId, (table) => {
      QUERIES[table].forEach((key) => stale.add(key));
      clearTimeout(timer);
      timer = setTimeout(flush, BATCH_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [gymId, qc]);
}
