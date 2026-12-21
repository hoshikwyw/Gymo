import { IonIcon, IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { arrowForward } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeaderboard } from '../data/queries';
import type { LeaderboardRow } from '../data/types';
import { useSession } from '../store/session';
import UserAvatar from './UserAvatar';

/**
 * Monthly attendance leaderboard: a card with the top three and the member's own place,
 * and "See all" for the full list. Counts gym visits (check-ins), not posts or workouts.
 */
export default function LeaderboardCard() {
  const { t } = useTranslation();
  const { data: rows = [] } = useLeaderboard();
  const { userId, role } = useSession();
  const [open, setOpen] = useState(false);
  const mine = rows.find((r) => r.memberId === userId);

  return (
    <section className="card leaderboard" aria-labelledby="leaderboard-title">
      <div className="row">
        <h2 id="leaderboard-title" className="card-title" style={{ margin: 0 }}>{t('leaderboard.title')}</h2>
        <span className="spacer" />
        {rows.length > 3 && (
          <IonButton fill="clear" size="small" onClick={() => setOpen(true)}>{t('leaderboard.seeAll')}<IonIcon slot="end" icon={arrowForward} aria-hidden="true" /></IonButton>
        )}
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
          {mine ? `${t('leaderboard.yourRank', { rank: mine.rank })} · ${t('leaderboard.visits', { count: mine.visits })}` : t('leaderboard.notYet')}
        </p>
      )}

      <IonModal isOpen={open} onDidDismiss={() => setOpen(false)} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>{t('leaderboard.sheetTitle')}</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setOpen(false)}>{t('common.close')}</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p className="card-title" style={{ margin: 0 }}>{t('leaderboard.title')}</p>
          <ol className="lb-list">
            {rows.map((r) => <LeaderboardLine key={r.memberId} row={r} me={r.memberId === userId} />)}
          </ol>
        </IonContent>
      </IonModal>
    </section>
  );
}

function LeaderboardLine({ row, me }: { row: LeaderboardRow; me: boolean }) {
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
      <span className="lb-visits">{t('leaderboard.visits', { count: row.visits })}</span>
    </li>
  );
}
