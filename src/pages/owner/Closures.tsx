import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClosureModal } from '../../components/Closures';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { api } from '../../data/api';
import { useClosures } from '../../data/queries';
import type { GymClosure } from '../../data/types';
import { currentClosures, daysGiven, formatRange, isOngoing, pastClosures, spanDays } from '../../lib/closures';
import { add, calendarClosed, trash } from '../../lib/icons';
import { useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';

/**
 * Days the gym is closed: coming up first, then past ones. The owner adds them (everyone is told and
 * members get the days back) and removes one added by mistake. The front desk sees them.
 */
export default function Closures() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useClosures();
  const isOwner = useIsOwner();
  const userId = useSession((s) => s.userId) ?? '';
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const [adding, setAdding] = useState(false);
  const list = query.data ?? [];
  const current = currentClosures(list);
  const past = pastClosures(list);

  const remove = (c: GymClosure) => {
    const given = daysGiven(c);
    void presentAlert({
      header: t('closures.removeTitle'),
      message: `${formatRange(c, lang)}. ${given > 0 ? t('closures.removeHint', { count: given }) : t('closures.removeHintNone')}`,
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('closures.removeYes'), role: 'destructive', handler: () => void run(() => api.removeClosure(c.id, userId), { loading: 'toast.saving', success: 'closures.removed' }) },
      ],
    });
  };

  const row = (c: GymClosure, done: boolean) => {
    const why = c.reason || t(`closures.kinds.${c.kind}`);
    const members = c.extensions.length;
    const status = !c.extend ? t('closures.notExtended')
      : !c.appliedAt ? t('closures.willGive')
      : members === 0 ? t('closures.givenNone')
      : t('closures.given', { count: members, days: daysGiven(c) });
    return (
      <IonItem key={c.id} className="closure-row" data-testid="closure-row">
        <IconTile slot="start" icon={calendarClosed} tone={done ? 'gray' : isOngoing(c) ? 'red' : 'orange'} />
        <IonLabel className="ion-text-wrap">
          <h3>{formatRange(c, lang)}</h3>
          <p>{why} · {t('closures.days', { count: spanDays(c.starts, c.ends) })}</p>
          {(isOwner || !c.extend) && <p className="muted">{status}</p>}
        </IonLabel>
        {isOwner && (
          <IonButton slot="end" fill="clear" color="medium" onClick={() => remove(c)} aria-label={t('closures.removeYes')} data-testid="closure-remove">
            <IonIcon slot="icon-only" icon={trash} />
          </IonButton>
        )}
      </IonItem>
    );
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('closures.title')}</IonTitle>
          {isOwner && (
            <IonButtons slot="end">
              <IonButton onClick={() => setAdding(true)} aria-label={t('closures.addTitle')} data-testid="closure-add">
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
          <EmptyState pose="coach">{t(isOwner ? 'closures.noneOwner' : 'closures.noneDesk')}</EmptyState>
        ) : (
          <>
            {current.length > 0 && (
              <>
                <h2 className="section-title">{t('closures.upcoming')}</h2>
                <IonList inset>{current.map((c) => row(c, false))}</IonList>
              </>
            )}
            {past.length > 0 && (
              <>
                <h2 className="section-title">{t('closures.past')}</h2>
                <IonList inset>{past.map((c) => row(c, true))}</IonList>
              </>
            )}
          </>
        )}
        {isOwner && (
          <div className="pad">
            <IonButton expand="block" onClick={() => setAdding(true)}>
              <IonIcon slot="start" icon={add} aria-hidden="true" />{t('closures.addTitle')}
            </IonButton>
          </div>
        )}
        <ClosureModal isOpen={adding} onClose={() => setAdding(false)} />
      </IonContent>
    </IonPage>
  );
}
