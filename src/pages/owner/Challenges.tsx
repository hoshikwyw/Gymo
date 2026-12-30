import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeMark, ChallengeModal, ChallengeSheet } from '../../components/Challenges';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { useBadges, useChallenges } from '../../data/queries';
import type { Challenge } from '../../data/types';
import { pastChallenges, runningChallenges, upcomingChallenges } from '../../lib/challenges';
import { formatDay } from '../../lib/dates';
import { add } from '../../lib/icons';
import { useIsOwner } from '../../store/session';

/**
 * Monthly challenges: running, coming up and finished. The owner sets one (members are told and see
 * their days on Today); tapping one shows each member's days and who earned the badge.
 */
export default function ChallengesPage() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useChallenges();
  const { data: badges = [] } = useBadges();
  const isOwner = useIsOwner();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Challenge>();
  const list = query.data ?? [];
  const sections = [
    { key: 'running', items: runningChallenges(list) },
    { key: 'upcoming', items: upcomingChallenges(list) },
    { key: 'past', items: pastChallenges(list) },
  ] as const;

  const row = (c: Challenge, past: boolean) => {
    const finished = badges.filter((b) => b.challengeId === c.id).length;
    return (
      <IonItem key={c.id} button detail onClick={() => setOpen(c)} data-testid="challenge-row">
        <span slot="start"><BadgeMark icon={c.icon} earned={!past} /></span>
        <IonLabel className="ion-text-wrap">
          <h3>{c.title}</h3>
          <p>{t('challenges.days', { count: c.goal })} · {formatDay(c.starts, lang)} – {formatDay(c.ends, lang)}</p>
          <p className="muted">{t('challenges.finished', { count: finished })}</p>
        </IonLabel>
      </IonItem>
    );
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('challenges.title')}</IonTitle>
          {isOwner && (
            <IonButtons slot="end">
              <IonButton onClick={() => setAdding(true)} aria-label={t('challenges.addTitle')} data-testid="challenge-add">
                <IonIcon slot="icon-only" icon={add} />
              </IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : list.length === 0 ? (
          <EmptyState pose="coach">{t(isOwner ? 'challenges.none' : 'challenges.noneDesk')}</EmptyState>
        ) : sections.filter((s) => s.items.length > 0).map((s) => (
          <div key={s.key}>
            <h2 className="section-title">{t(`challenges.${s.key}`)}</h2>
            <IonList inset>{s.items.map((c) => row(c, s.key === 'past'))}</IonList>
          </div>
        ))}
        {isOwner && (
          <div className="pad">
            <IonButton expand="block" onClick={() => setAdding(true)}>
              <IonIcon slot="start" icon={add} aria-hidden="true" />{t('challenges.addTitle')}
            </IonButton>
          </div>
        )}
        <ChallengeModal isOpen={adding} onClose={() => setAdding(false)} />
        <ChallengeSheet challenge={open} onClose={() => setOpen(undefined)} />
      </IonContent>
    </IonPage>
  );
}
