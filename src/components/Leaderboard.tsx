import { IonButton, IonIcon, IonItem, IonLabel } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useLeaderboard } from '../data/queries';
import type { LeaderboardRow } from '../data/types';
import { useSession } from '../store/session';
import { BadgeCount } from './Challenges';
import UserAvatar from './UserAvatar';
import { arrowRight } from '../lib/icons';

/**
 * Attendance leaderboard card on Community: the top three by days at the gym this month and the
 * member's own place. "See all" opens the full board (week, month or year).
 */
export default function LeaderboardCard() {
  const { t } = useTranslation();
  const { data: rows = [] } = useLeaderboard();
  const { userId, role } = useSession();
  const mine = rows.find((r) => r.memberId === userId);
  const base = role === 'member' ? '/member' : '/owner';

  return (
    <section className="card leaderboard" aria-labelledby="leaderboard-title">
      <div className="row">
        <h2 id="leaderboard-title" className="card-title" style={{ margin: 0 }}>{t('leaderboard.title')}</h2>
        <span className="spacer" />
        <IonButton fill="clear" size="small" routerLink={`${base}/community/leaderboard`} data-testid="lb-see-all">
          {t('leaderboard.seeAll')}<IonIcon slot="end" icon={arrowRight} aria-hidden="true" />
        </IonButton>
      </div>

      {rows.length === 0 ? (
        <p className="muted" style={{ margin: '8px 0 0' }}>{t('leaderboard.empty')}</p>
      ) : (
        <ol className="lb-list">
          {rows.slice(0, 3).map((r) => <LeaderboardLine key={r.memberId} row={r} me={r.memberId === userId} />)}
        </ol>
      )}

      {role === 'member' && rows.length > 0 && (
        <p className="lb-mine">
          {mine ? `${t('leaderboard.yourRank', { rank: mine.rank })} · ${t('leaderboard.days', { count: mine.visits })}` : t('leaderboard.notYet')}
        </p>
      )}
    </section>
  );
}

/** On a member's Today: their place on this month's board, when they are on it. Opens the board. */
export function LeaderboardPlaceCard() {
  const { t } = useTranslation();
  const { data: rows = [] } = useLeaderboard();
  const { userId } = useSession();
  const mine = rows.find((r) => r.memberId === userId);
  if (!mine) return null;
  return (
    <IonItem lines="none" className="card lb-place" routerLink="/member/community/leaderboard" detail data-testid="lb-place">
      <span slot="start" className={`lb-rank${mine.rank <= 3 ? ` top${mine.rank}` : ''}`} aria-hidden="true">{mine.rank}</span>
      <IonLabel className="ion-text-wrap">
        <h3>{t('leaderboard.yourRank', { rank: mine.rank })}</h3>
        <p>{t('leaderboard.placeHint', { count: mine.visits })}</p>
      </IonLabel>
    </IonItem>
  );
}

export function LeaderboardLine({ row, me }: { row: LeaderboardRow; me: boolean }) {
  const { t } = useTranslation();
  return (
    <li className={`lb-line${me ? ' me' : ''}`}>
      <span className={`lb-rank${row.rank <= 3 ? ` top${row.rank}` : ''}`} aria-label={t('leaderboard.rank', { rank: row.rank })}>
        {row.rank}
      </span>
      <UserAvatar id={row.memberId} />
      <span className="lb-name">
        {row.name}
        {me && <span className="lb-you"> · {t('leaderboard.you')}</span>}
      </span>
      <BadgeCount memberId={row.memberId} />
      <span className="lb-visits">{t('leaderboard.days', { count: row.visits })}</span>
    </li>
  );
}
