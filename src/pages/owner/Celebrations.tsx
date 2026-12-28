import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { GreetModal } from '../../components/Celebrations';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { useCelebrations, useGymUsers, useMembers } from '../../data/queries';
import type { Celebration, User } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { occasionTitle, whenText } from '../../lib/celebrations';
import { timeAgo, todayKey } from '../../lib/dates';
import { checkCircle, gift, star, calendar } from '../../lib/icons';
import { IconTile } from '../../components/Tiles';

const ICONS = { birthday: gift, visits: star, anniversary: calendar } as const;
const TONES = { birthday: 'purple', visits: 'orange', anniversary: 'blue' } as const;

/**
 * Birthdays and milestones at the desk: members to greet (birthdays and anniversaries from 2 days ago to
 * 7 days ahead, visit milestones reached this week), then those already greeted, with who did it.
 */
export default function Celebrations() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useCelebrations();
  const { data: members = [] } = useMembers();
  const { data: people = [] } = useGymUsers();
  const view = useBranchView();
  const [greeting, setGreeting] = useState<{ member: User; occasion: Celebration }>();
  const today = todayKey();
  const rows = (query.data ?? [])
    .map((c) => ({ c, member: members.find((m) => m.id === c.memberId) }))
    .filter((r): r is { c: Celebration; member: User } => !!r.member && view.inView(r.member));
  // Still to greet: from today on, and the last 2 days in case someone was missed.
  const toGreet = rows.filter((r) => !r.c.greetedAt);
  const greeted = rows.filter((r) => r.c.greetedAt);

  const row = ({ c, member }: { c: Celebration; member: User }) => (
    <IonItem key={`${c.memberId}-${c.kind}-${c.value}`} className={`celebrate-row${c.onDate === today ? ' today' : ''}`}
      routerLink={c.greetedAt ? `/owner/members/${member.id}` : undefined} detail={!!c.greetedAt}>
      <IconTile slot="start" icon={ICONS[c.kind]} tone={TONES[c.kind]} />
      <IonLabel className="ion-text-wrap">
        <h3>{member.name}</h3>
        <p className="celebrate-what">{occasionTitle(c.kind, c.value)} · {whenText(c.onDate)}</p>
        {c.greetedAt && (
          <p className="celebrate-done">
            <IonIcon icon={checkCircle} aria-hidden="true" />{' '}
            {(() => {
              const name = people.find((p) => p.id === c.greetedBy)?.name;
              return name ? t('celebrate.greetedBy', { name, when: timeAgo(c.greetedAt) }) : t('celebrate.greetedNoName', { when: timeAgo(c.greetedAt) });
            })()}
            {!!c.giftDays && ` · ${t('celebrate.giftGiven', { count: c.giftDays })}`}
          </p>
        )}
      </IonLabel>
      {!c.greetedAt && (
        <IonButton slot="end" size="small" onClick={() => setGreeting({ member, occasion: c })}>{t('celebrate.greet')}</IonButton>
      )}
    </IonItem>
  );

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('celebrate.pageTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : rows.length === 0 ? (
          <EmptyState pose="coach">{t('celebrate.none')}</EmptyState>
        ) : (
          <>
            {toGreet.length > 0 && (
              <>
                <h2 className="section-title">{t('celebrate.toGreet')}</h2>
                <IonList inset className="celebrate-list">{toGreet.map(row)}</IonList>
              </>
            )}
            {greeted.length > 0 && (
              <>
                <h2 className="section-title">{t('celebrate.greeted')}</h2>
                <IonList inset className="celebrate-list">{greeted.map(row)}</IonList>
              </>
            )}
          </>
        )}
        <GreetModal member={greeting?.member} occasion={greeting?.occasion} onClose={() => setGreeting(undefined)} />
      </IonContent>
    </IonPage>
  );
}
