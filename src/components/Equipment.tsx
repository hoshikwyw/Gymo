import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonSelect,
  IonSelectOption, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useEquipment, useGymUsers, useRepairs } from '../data/queries';
import type { Equipment, User } from '../data/types';
import i18n from '../i18n';
import { useBranchView } from '../lib/branches';
import { formatDay, formatMMK, timeAgo } from '../lib/dates';
import { SERVICE_MONTHS, activeEquipment, areasOf, nextService, serviceDue } from '../lib/equipment';
import { wrench } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { useIsOwner, useSession } from '../store/session';
import ChipButton from './ChipButton';

/** On the member's Today: machines out of order at their branch, so they don't come for one. */
export function OutOfOrderCard({ me }: { me: User }) {
  const { t } = useTranslation();
  const { data: list = [] } = useEquipment();
  const broken = activeEquipment(list).filter((e) => e.brokenAt && (!me.branchId || !e.branchId || e.branchId === me.branchId));
  if (broken.length === 0) return null;
  return (
    <div className="card out-of-order" role="status">
      <IonIcon icon={wrench} aria-hidden="true" />
      <div>
        <h3>{t('equipment.outTitle', { count: broken.length })}</h3>
        <p>{broken.map((e) => e.name).join(', ')}</p>
        <p className="muted">{t('equipment.outHint')}</p>
      </div>
    </div>
  );
}

/** A machine: what is wrong or when it is serviced next, and what the desk or owner can do. */
export function EquipmentSheet({ item, onClose, onEdit }: { item?: Equipment; onClose: () => void; onEdit: (e: Equipment) => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const isOwner = useIsOwner();
  const userId = useSession((s) => s.userId) ?? '';
  const { data: people = [] } = useGymUsers();
  const { data: repairs = [] } = useRepairs(isOwner);
  const [logging, setLogging] = useState<'repair' | 'service'>();
  const history = item ? repairs.filter((r) => r.equipmentId === item.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10) : [];
  const nameOf = (id?: string | null) => people.find((p) => p.id === id)?.name;

  const markBroken = () => item && presentAlert({
    header: t('equipment.brokenTitle', { name: item.name }),
    message: t('equipment.brokenHint'),
    inputs: [{ name: 'note', type: 'text', placeholder: t('equipment.brokenPlaceholder'), value: item.brokenNote ?? '', attributes: { maxlength: 200 } }],
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('equipment.brokenYes'),
        handler: (v: { note: string }) => void run(() => api.reportBroken(item.id, v.note ?? '', userId), {
          loading: 'toast.saving', success: i18n.t('equipment.markedBroken', { name: item.name }),
        }),
      },
    ],
  });

  const next = item && nextService(item);
  return (
    <IonModal isOpen={!!item} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{item?.name}</IonTitle>
          {isOwner && item && (
            <IonButtons slot="end"><IonButton onClick={() => onEdit(item)}>{t('common.edit')}</IonButton></IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {item && (
          <div className="stack equipment-sheet">
            {item.brokenAt ? (
              <div className="equipment-status broken">
                <strong>{t('equipment.outOfOrder')}</strong>
                {item.brokenNote && <p>{item.brokenNote}</p>}
                <p className="muted">
                  {nameOf(item.brokenBy) ? t('equipment.brokenBy', { name: nameOf(item.brokenBy), when: timeAgo(item.brokenAt) })
                    : t('equipment.brokenSince', { when: timeAgo(item.brokenAt) })}
                </p>
              </div>
            ) : (
              <div className="equipment-status ok"><strong>{t('equipment.working')}</strong></div>
            )}
            {next && (
              <p className={serviceDue(item) ? 'equipment-due' : 'muted'} style={{ margin: 0 }}>
                {t('equipment.nextService', { date: formatDay(next, lang) })}
                {item.lastService && ` · ${t('equipment.lastService', { date: formatDay(item.lastService, lang) })}`}
              </p>
            )}
            {item.brokenAt ? (
              <>
                <IonButton expand="block" onClick={() => setLogging('repair')} data-testid="equipment-fixed">{t('equipment.fixed')}</IonButton>
                <IonButton expand="block" fill="outline" disabled={busy} onClick={markBroken}>{t('equipment.changeNote')}</IonButton>
              </>
            ) : (
              <IonButton expand="block" color="danger" fill="outline" disabled={busy} onClick={markBroken} data-testid="equipment-broken">
                {t('equipment.markBroken')}
              </IonButton>
            )}
            {item.serviceMonths && (
              <IonButton expand="block" fill="outline" onClick={() => setLogging('service')} data-testid="equipment-serviced">
                {t('equipment.serviced')}
              </IonButton>
            )}
            {isOwner && history.length > 0 && (
              <div>
                <p className="card-title">{t('equipment.history')}</p>
                <IonList inset className="flush">
                  {history.map((r) => (
                    <IonItem key={r.id}>
                      <IonLabel className="ion-text-wrap">
                        <h3>{t(`equipment.kind.${r.kind}`)} · {formatDay(r.day, lang)}</h3>
                        <p>{[r.problem, r.note].filter(Boolean).join(' → ') || t('equipment.noNote')}</p>
                      </IonLabel>
                      {r.cost > 0 && <span slot="end" className="equipment-cost">{formatMMK(r.cost)}</span>}
                    </IonItem>
                  ))}
                </IonList>
              </div>
            )}
          </div>
        )}
        <RepairModal item={item} kind={logging} onClose={() => setLogging(undefined)} onDone={() => { setLogging(undefined); onClose(); }} />
      </IonContent>
    </IonModal>
  );
}

/** Logging a repair (it works again) or a service; the owner may add what it cost. */
function RepairModal({ item, kind, onClose, onDone }: { item?: Equipment; kind?: 'repair' | 'service'; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const isOwner = useIsOwner();
  const userId = useSession((s) => s.userId) ?? '';
  const { run, busy } = useAction();
  const [note, setNote] = useState('');
  const [cost, setCost] = useState<number | null>(null);
  const open = !!item && !!kind;

  const save = () => {
    if (!item || !kind) return;
    if (cost != null && (!Number.isInteger(cost) || cost < 0)) return void toast.warning(t('equipment.costWrong'));
    void run(() => api.logRepair(item.id, { kind, cost: cost ?? 0, note }, userId), {
      loading: 'toast.saving',
      success: i18n.t(kind === 'repair' ? 'equipment.repaired' : 'equipment.servicedDone', { name: item.name }),
    }).then((r) => {
      if (!r) return;
      setNote('');
      setCost(null);
      onDone();
    });
  };

  return (
    <IonModal isOpen={open} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 0.9]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(kind === 'service' ? 'equipment.serviceTitle' : 'equipment.repairTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {open && (
          <div className="stack">
            <strong>{item.name}</strong>
            {kind === 'repair' && item.brokenNote && <p className="muted" style={{ margin: 0 }}>{item.brokenNote}</p>}
            <IonInput
              label={t('equipment.whatDone')} labelPlacement="stacked" fill="outline" maxlength={200} value={note}
              placeholder={t(kind === 'service' ? 'equipment.servicePlaceholder' : 'equipment.repairPlaceholder')}
              onIonInput={(e) => setNote(e.detail.value ?? '')} data-testid="repair-note"
            />
            {isOwner ? (
              <IonInput
                label={t('equipment.cost')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" value={cost ?? ''}
                helperText={t('equipment.costHint')} onIonInput={(e) => setCost(e.detail.value ? Number(e.detail.value) : null)}
                data-testid="repair-cost"
              />
            ) : <p className="muted" style={{ margin: 0 }}>{t('equipment.costOwner')}</p>}
            <IonButton expand="block" disabled={busy} onClick={save} data-testid="repair-save">
              {t(kind === 'service' ? 'equipment.serviced' : 'equipment.fixed')}
            </IonButton>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}

/** The owner adds a machine or changes one: name, area, how often it is serviced, branch; or removes it. */
export function EquipmentEditModal({ item, isOpen, onClose }: { item?: Equipment; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.8} breakpoints={[0, 0.8, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(item ? 'equipment.editTitle' : 'equipment.addTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{isOpen && <EquipmentForm item={item} onDone={onClose} />}</IonContent>
    </IonModal>
  );
}

function EquipmentForm({ item, onDone }: { item?: Equipment; onDone: () => void }) {
  const { t } = useTranslation();
  const { data: list = [] } = useEquipment();
  const view = useBranchView();
  const gymId = useSession((s) => s.gymId) ?? '';
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [name, setName] = useState(item?.name ?? '');
  const [area, setArea] = useState(item?.area ?? '');
  const [months, setMonths] = useState<number | null>(item?.serviceMonths ?? null);
  const [branch, setBranch] = useState<string | null>(item?.branchId ?? view.current?.id ?? view.branches[0]?.id ?? null);
  const areas = areasOf(list);

  const save = () => {
    if (!name.trim()) return void toast.warning(t('equipment.nameMissing'));
    void run(() => api.saveEquipment(gymId, { id: item?.id, name, area, serviceMonths: months, branchId: view.multi ? branch : undefined }), {
      loading: 'toast.saving', success: i18n.t(item ? 'equipment.saved' : 'equipment.added', { name: name.trim() }),
    }).then((e) => e && onDone());
  };

  const remove = () => item && presentAlert({
    header: t('equipment.removeTitle', { name: item.name }),
    message: t('equipment.removeHint'),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('equipment.removeYes'), role: 'destructive',
        handler: () => void run(() => api.removeEquipment(item.id), { loading: 'toast.working', success: i18n.t('equipment.removed', { name: item.name }) })
          .then((r) => r && onDone()),
      },
    ],
  });

  return (
    <div className="stack equipment-form">
      <IonInput
        label={t('equipment.name')} labelPlacement="stacked" fill="outline" maxlength={60} value={name}
        placeholder={t('equipment.namePlaceholder')} onIonInput={(e) => setName(e.detail.value ?? '')} data-testid="equipment-name"
      />
      <IonInput
        label={t('equipment.area')} labelPlacement="stacked" fill="outline" maxlength={40} value={area}
        placeholder={t('equipment.areaPlaceholder')} onIonInput={(e) => setArea(e.detail.value ?? '')} data-testid="equipment-area"
      />
      {areas.length > 0 && (
        <div className="chips">
          {areas.map((a) => <ChipButton key={a} selected={a === area} onClick={() => setArea(a)}>{a}</ChipButton>)}
        </div>
      )}
      <div>
        <p className="card-title">{t('equipment.serviceEvery')}</p>
        <div className="chips">
          <ChipButton selected={months == null} onClick={() => setMonths(null)}>{t('equipment.noService')}</ChipButton>
          {SERVICE_MONTHS.map((m) => (
            <ChipButton key={m} selected={months === m} onClick={() => setMonths(m)}>{t('members.months', { count: m })}</ChipButton>
          ))}
        </div>
      </div>
      {view.multi && (
        <IonSelect label={t('equipment.branch')} labelPlacement="stacked" fill="outline" interface="action-sheet" value={branch}
          onIonChange={(e) => setBranch(e.detail.value)}>
          {view.branches.map((b) => <IonSelectOption key={b.id} value={b.id}>{b.name}</IonSelectOption>)}
        </IonSelect>
      )}
      <IonButton expand="block" disabled={busy} onClick={save} data-testid="equipment-save">{t('common.save')}</IonButton>
      {item && <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={remove}>{t('equipment.remove')}</IonButton>}
    </div>
  );
}
