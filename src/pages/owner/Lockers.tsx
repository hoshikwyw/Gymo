import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonRefresher, IonRefresherContent, IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { LockerSetupModal, LockerSheet, RentLockerModal, type RentTarget } from '../../components/Lockers';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { useLockerRentals, useLockers, useMembers } from '../../data/queries';
import { useBranchView } from '../../lib/branches';
import { formatDayMonth, formatMMK } from '../../lib/dates';
import { add, edit } from '../../lib/icons';
import { lockerViews, type LockerView } from '../../lib/lockers';
import { useGym } from '../../data/queries';
import { useIsOwner } from '../../store/session';

/**
 * The lockers at the desk: a grid of free, taken and ending-soon lockers. Tap a free one to rent it, a
 * taken one to see who has it, extend or take it back. The owner sets the price and adds lockers here.
 */
export default function Lockers() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useLockers();
  const { data: rentals = [] } = useLockerRentals();
  const { data: members = [] } = useMembers();
  const { data: gym } = useGym();
  const view = useBranchView();
  const isOwner = useIsOwner();
  const [open, setOpen] = useState<LockerView>();
  const [renting, setRenting] = useState<RentTarget>();
  const [setup, setSetup] = useState(false);
  const views = lockerViews(query.data ?? [], rentals).filter((v) => view.inView(v.locker));
  const free = views.filter((v) => v.state === 'free').length;
  const memberOf = (v?: LockerView) => members.find((m) => m.id === v?.memberId);
  // The sheet follows the data: after renting or taking back, it shows the locker as it is now.
  const current = open && (views.find((v) => v.locker.id === open.locker.id) ?? open);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('lockers.title')}</IonTitle>
          {isOwner && (
            <IonButtons slot="end">
              <IonButton onClick={() => setSetup(true)} aria-label={t('lockers.setup')} data-testid="locker-setup">
                <IonIcon slot="icon-only" icon={edit} />
              </IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : views.length === 0 ? (
          <>
            <EmptyState pose="coach">{t(isOwner ? 'lockers.noneOwner' : 'lockers.noneDesk')}</EmptyState>
            {isOwner && (
              <div className="pad">
                <IonButton expand="block" onClick={() => setSetup(true)}>
                  <IonIcon slot="start" icon={add} aria-hidden="true" />{t('lockers.setup')}
                </IonButton>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="locker-summary pad">
              <strong>{t('lockers.linkFree', { free, total: views.length })}</strong>
              {!!gym?.lockerPrice && <span className="muted"> · {formatMMK(gym.lockerPrice)} / {t('members.months', { count: 1 })}</span>}
            </div>
            <div className="locker-legend pad" aria-hidden="true">
              <span className="dot free" />{t('lockers.free')}
              <span className="dot taken" />{t('lockers.taken')}
              <span className="dot ending" />{t('lockers.ending')}
            </div>
            <div className="locker-grid pad">
              {views.map((v) => {
                const who = memberOf(v);
                return (
                  <button key={v.locker.id} type="button" className={`locker-tile ${v.state}`} onClick={() => setOpen(v)}
                    aria-label={`${t('lockers.lockerNo', { number: v.locker.number })}, ${t(`lockers.${v.state}`)}${who ? `, ${who.name}` : ''}`}>
                    <span className="locker-number">{v.locker.number}</span>
                    <span className="locker-who">{v.state === 'free' ? t('lockers.free') : who?.name ?? t('lockers.taken')}</span>
                    {v.lastDay && <span className="locker-until">{t('lockers.tileUntil', { date: formatDayMonth(new Date(`${v.lastDay}T12:00:00`), lang) })}</span>}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <LockerSheet view={current} member={memberOf(current)} onClose={() => setOpen(undefined)}
          onRent={(target) => { setOpen(undefined); setRenting(target); }} />
        <RentLockerModal target={renting} onClose={() => setRenting(undefined)} />
        <LockerSetupModal isOpen={setup} onClose={() => setSetup(false)} />
      </IonContent>
    </IonPage>
  );
}
