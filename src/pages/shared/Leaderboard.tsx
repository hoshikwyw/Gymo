import {
  IonBackButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonPage, IonRefresher, IonRefresherContent,
  IonSegment, IonSegmentButton, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LeaderboardLine } from '../../components/Leaderboard';
import { BadgeCount } from '../../components/Challenges';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import UserAvatar from '../../components/UserAvatar';
import { api } from '../../data/api';
import { useLeaderboard, useMe } from '../../data/queries';
import type { LeaderboardRow } from '../../data/types';
import { LEADERBOARD_PERIODS, type LeaderboardPeriod } from '../../lib/leaderboard';
import { useAction } from '../../lib/notify';
import { useSession } from '../../store/session';

/**
 * The attendance leaderboard: members by the days they came this week, month or year, the top three
 * on a podium, then everyone else. Members see their own place and can keep themselves off the board.
 */
export default function Leaderboard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const query = useLeaderboard(period);
  const { data: me } = useMe();
  const { userId, role } = useSession();
  const { run, busy } = useAction();
  const rows = query.data ?? [];
  const mine = rows.find((r) => r.memberId === userId);
  const top = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const rest = rows.slice(top.length);
  const isMember = role === 'member';
  const back = isMember ? '/member/community' : '/owner/community';

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={back} text={t('tabs.community')} /></IonButtons>
          <IonTitle>{t('leaderboard.pageTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries({ queryKey: ['leaderboard'] }); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <div className="pad">
          <IonSegment value={period} onIonChange={(e) => setPeriod(e.detail.value as LeaderboardPeriod)} data-testid="lb-period">
            {LEADERBOARD_PERIODS.map((p) => (
              <IonSegmentButton key={p} value={p}><IonLabel>{t(`leaderboard.period.${p}`)}</IonLabel></IonSegmentButton>
            ))}
          </IonSegment>
        </div>

        {isMember && me && (
          <div className="card lb-me" role="status">
            {me.hideFromLeaderboard ? <p>{t('leaderboard.hidden')}</p>
              : mine ? (
                <p><strong>{t(`leaderboard.yourPlace.${period}`, { rank: mine.rank })}</strong> · {t('leaderboard.days', { count: mine.visits })}</p>
              ) : <p>{t(`leaderboard.notYetPeriod.${period}`)}</p>}
          </div>
        )}

        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : rows.length === 0 ? (
          <EmptyState pose="coach">{t(`leaderboard.emptyPeriod.${period}`)}</EmptyState>
        ) : (
          <>
            <Podium rows={top} userId={userId} />
            {rest.length > 0 && (
              <div className="card">
                <ol className="lb-list" start={rest[0].rank}>
                  {rest.map((r) => <LeaderboardLine key={r.memberId} row={r} me={r.memberId === userId} />)}
                </ol>
              </div>
            )}
          </>
        )}

        {isMember && me && (
          <IonList inset className="lb-setting">
            <IonItem>
              <IonToggle
                checked={!me.hideFromLeaderboard} disabled={busy} justify="space-between" data-testid="lb-show-me"
                onIonChange={(e) => {
                  const show = e.detail.checked;
                  if (show === !me.hideFromLeaderboard) return;
                  void run(() => api.updateMember(me.id, { hideFromLeaderboard: !show }), {
                    loading: 'toast.saving', success: show ? 'leaderboard.shown' : 'leaderboard.hiddenNow',
                  });
                }}
              >
                <span className="lb-setting-title">{t('leaderboard.showMe')}</span>
                <p className="ion-text-wrap lb-setting-hint">{t('leaderboard.showMeHint')}</p>
              </IonToggle>
            </IonItem>
          </IonList>
        )}
      </IonContent>
    </IonPage>
  );
}

/** The top three: second on the left, first in the middle (raised), third on the right. */
function Podium({ rows, userId }: { rows: LeaderboardRow[]; userId: string | null }) {
  const { t } = useTranslation();
  const order = [rows[1], rows[0], rows[2]].filter((r): r is LeaderboardRow => !!r);
  return (
    <ol className="lb-podium" aria-label={t('leaderboard.top3')}>
      {order.map((r) => (
        <li key={r.memberId} className={`lb-step place${Math.min(r.rank, 3)}${r.memberId === userId ? ' me' : ''}`}>
          <UserAvatar id={r.memberId} size={r.rank === 1 ? 64 : 52} />
          <span className="lb-step-name">{r.name}</span>
          <span className="lb-step-days">{t('leaderboard.days', { count: r.visits })}</span>
          <BadgeCount memberId={r.memberId} />
          <span className={`lb-rank top${Math.min(r.rank, 3)}`} aria-label={t('leaderboard.rank', { rank: r.rank })}>{r.rank}</span>
        </li>
      ))}
    </ol>
  );
}
