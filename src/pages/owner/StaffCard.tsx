import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonTitle,
  IonToolbar, useIonActionSheet, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../data/api';
import { SectionHead } from '../../components/Tiles';
import { useStaff } from '../../data/queries';
import type { Gym, User } from '../../data/types';
import i18n from '../../i18n';
import { toast, useAction } from '../../lib/notify';
import UserAvatar from '../../components/UserAvatar';
import BranchPicker from '../../components/BranchPicker';
import { useBranchView } from '../../lib/branches';
import { add, key, personAdd, phone, trash } from '../../lib/icons';

/**
 * The owner's front-desk staff. Staff add members, take payments and check members in,
 * but never see income or reports and cannot change prices, settings or staff.
 */
export default function StaffCard({ gym }: { gym: Gym }) {
  const { t } = useTranslation();
  const { data: staff = [] } = useStaff();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [presentCode] = useIonAlert();
  const [adding, setAdding] = useState(false);
  const view = useBranchView();
  const [presentSheet] = useIonActionSheet();

  // Which branch's front desk they work at: their Home and Members open on it.
  const pickBranch = (person: User) =>
    presentSheet({
      header: `${t('branch.home')}: ${person.name}`,
      buttons: [
        ...view.branches.map((b) => ({
          text: b.name,
          handler: () => {
            if (b.id !== person.branchId) {
              void run(() => api.setHomeBranch(person.id, b.id), { loading: 'toast.saving', success: 'toast.saved' });
            }
          },
        })),
        { text: t('common.cancel'), role: 'cancel' },
      ],
    });

  const confirmReset = (person: User) =>
    presentAlert({
      header: t('staff.resetPassword'),
      message: t('members.resetConfirm', { name: person.name }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('staff.resetPassword'),
          handler: () => void run(() => api.resetStaffPassword(person.id), { success: 'toast.passwordReset' }).then((code) => {
            if (code) {
              void presentCode({
                cssClass: 'code-alert',
                header: t('members.resetCodeTitle'),
                subHeader: `${code.slice(0, 4)} ${code.slice(4)}`,
                message: t('members.resetCodeHint', { name: person.name }),
                buttons: [{ text: t('common.done'), role: 'cancel' }],
              });
            }
          }),
        },
      ],
    });

  const confirmRemove = (person: User) =>
    presentAlert({
      header: t('staff.removeTitle', { name: person.name }),
      message: t('staff.removeConfirm'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('staff.remove'),
          role: 'destructive',
          handler: () => void run(() => api.removeStaff(person.id), { success: 'toast.staffRemoved' }),
        },
      ],
    });

  return (
    <>
      <SectionHead title={t('staff.title')}>
        <IonButton fill="outline" size="small" aria-label={t('staff.add')} onClick={() => setAdding(true)}>
          <IonIcon slot="start" icon={add} aria-hidden="true" />
          {t('common.add')}
        </IonButton>
      </SectionHead>
      <p className="muted pad" style={{ marginTop: 0 }}>{t('staff.hint')}</p>
      {staff.length === 0 ? (
        <div className="empty">{t('staff.none')}</div>
      ) : (
        <IonList inset className="staff-list">
          {staff.map((s) => (
            <IonItem key={s.id}>
              <UserAvatar slot="start" id={s.id} />
              <IonLabel className="ion-text-wrap">
                <h3>{s.name}</h3>
                <p>{s.phone}</p>
                {view.multi && (
                  <p>
                    <button type="button" className="link-button" disabled={busy} onClick={() => pickBranch(s)}>
                      {t('branch.home')}: {view.nameOf(s.branchId) || '—'}
                    </button>
                  </p>
                )}
                {/* Only the server backend has app accounts; the offline demo leaves this undefined. */}
                {s.appLinked !== undefined && (
                  <p className="row app-state">
                    <IonIcon icon={s.appLinked ? phone : personAdd} color={s.appLinked ? 'success' : 'medium'} aria-hidden="true" />
                    {s.appLinked ? t('members.appLinked') : t('staff.joinHint', { code: gym.joinCode })}
                  </p>
                )}
              </IonLabel>
              {s.appLinked !== false && (
                <IonButton slot="end" fill="clear" color="medium" disabled={busy}
                  aria-label={`${t('staff.resetPassword')}: ${s.name}`} onClick={() => confirmReset(s)}>
                  <IonIcon slot="icon-only" icon={key} />
                </IonButton>
              )}
              <IonButton slot="end" fill="clear" color="medium" disabled={busy}
                aria-label={t('staff.removeTitle', { name: s.name })} onClick={() => confirmRemove(s)}>
                <IonIcon slot="icon-only" icon={trash} />
              </IonButton>
            </IonItem>
          ))}
        </IonList>
      )}
      <AddStaffModal gym={gym} isOpen={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function AddStaffModal({ gym, isOpen, onClose }: { gym: Gym; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: '', phone: '' });
  const view = useBranchView();
  const [chosen, setChosen] = useState<string | null>(null);
  const branchId = chosen ?? view.current?.id ?? view.branches[0]?.id ?? null;

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const added = await run(() => api.addStaff(gym.id, { ...form, branchId: view.multi ? branchId : null }), {
      loading: 'toast.saving',
      success: (person) => i18n.t('toast.staffAdded', { name: person.name }),
    });
    if (added) {
      setForm({ name: '', phone: '' });
      onClose();
    }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('staff.add')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('auth.name')} labelPlacement="stacked" fill="outline" autocomplete="off" value={form.name}
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('auth.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel"
            placeholder="09 xxx xxx xxx" value={form.phone}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          {view.multi && (
            <div>
              <p className="card-title" style={{ marginBottom: 4 }}>{t('branch.home')}</p>
              <BranchPicker all={false} value={branchId} onChange={setChosen} />
            </div>
          )}
          <p className="muted" style={{ margin: 0 }}>{t('staff.joinHint', { code: gym.joinCode })}</p>
        </div>
      </IonContent>
    </IonModal>
  );
}
