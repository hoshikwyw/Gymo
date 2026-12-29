import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { EquipmentEditModal, EquipmentSheet } from '../../components/Equipment';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { useEquipment } from '../../data/queries';
import type { Equipment as Machine } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { formatDay, timeAgo } from '../../lib/dates';
import { activeEquipment, nextService, serviceDue } from '../../lib/equipment';
import { add, calendar, checkCircle, wrench } from '../../lib/icons';
import { useIsOwner } from '../../store/session';

/**
 * The gym's machines: out of order first, then services due within a week, then the rest by area.
 * Tap one to mark it out of order, fixed or serviced. The owner adds and changes machines here.
 */
export default function Equipment() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useEquipment();
  const view = useBranchView();
  const isOwner = useIsOwner();
  const [openId, setOpenId] = useState<string>();
  const [editing, setEditing] = useState<{ item?: Machine }>();
  const list = activeEquipment(query.data ?? []).filter(view.inView);
  const broken = list.filter((e) => e.brokenAt);
  const due = list.filter((e) => !e.brokenAt && serviceDue(e));
  const rest = list.filter((e) => !e.brokenAt && !serviceDue(e));
  const areas = [...new Set(rest.map((e) => e.area))];
  // The sheet follows the data: after a change it shows the machine as it is now.
  const open = list.find((e) => e.id === openId);

  const row = (e: Machine) => {
    const next = nextService(e);
    return (
      <IonItem key={e.id} button detail onClick={() => setOpenId(e.id)} className={`equipment-row${e.brokenAt ? ' broken' : ''}`}>
        <IconTile slot="start" icon={e.brokenAt ? wrench : serviceDue(e) ? calendar : checkCircle} tone={e.brokenAt ? 'red' : serviceDue(e) ? 'orange' : 'green'} />
        <IonLabel className="ion-text-wrap">
          <h3>{e.name}</h3>
          <p>
            {e.brokenAt ? `${e.brokenNote ?? t('equipment.outOfOrder')} · ${timeAgo(e.brokenAt)}`
              : next ? t('equipment.nextService', { date: formatDay(next, lang) }) : t('equipment.working')}
            {(e.brokenAt || serviceDue(e)) && e.area ? ` · ${e.area}` : ''}
          </p>
        </IonLabel>
      </IonItem>
    );
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('equipment.title')}</IonTitle>
          {isOwner && (
            <IonButtons slot="end">
              <IonButton onClick={() => setEditing({})} aria-label={t('equipment.addTitle')} data-testid="equipment-add">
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
        <BranchPicker />
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : list.length === 0 ? (
          <>
            <EmptyState pose="coach">{t(isOwner ? 'equipment.noneOwner' : 'equipment.noneDesk')}</EmptyState>
            {isOwner && (
              <div className="pad">
                <IonButton expand="block" onClick={() => setEditing({})}>
                  <IonIcon slot="start" icon={add} aria-hidden="true" />{t('equipment.addTitle')}
                </IonButton>
              </div>
            )}
          </>
        ) : (
          <>
            {broken.length > 0 && (
              <>
                <h2 className="section-title">{t('equipment.outTitle', { count: broken.length })}</h2>
                <IonList inset className="equipment-list">{broken.map(row)}</IonList>
              </>
            )}
            {due.length > 0 && (
              <>
                <h2 className="section-title">{t('equipment.dueTitle', { count: due.length })}</h2>
                <IonList inset className="equipment-list">{due.map(row)}</IonList>
              </>
            )}
            {areas.map((a) => (
              <div key={a || '-'}>
                <h2 className="section-title">{a || t('equipment.otherArea')}</h2>
                <IonList inset className="equipment-list">{rest.filter((e) => e.area === a).map(row)}</IonList>
              </div>
            ))}
          </>
        )}
        <EquipmentSheet item={open} onClose={() => setOpenId(undefined)} onEdit={(item) => { setOpenId(undefined); setEditing({ item }); }} />
        <EquipmentEditModal item={editing?.item} isOpen={!!editing} onClose={() => setEditing(undefined)} />
      </IonContent>
    </IonPage>
  );
}
