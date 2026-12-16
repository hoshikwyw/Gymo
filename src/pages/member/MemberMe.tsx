import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonNote,
  IonPage, IonTitle, IonToolbar,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { createOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountSettings from '../../components/AccountSettings';
import ContactButtons from '../../components/ContactButtons';
import StatusBadge from '../../components/StatusBadge';
import { api } from '../../data/api';
import { PausedNote } from '../../components/MembershipPause';
import { GymHoursLine } from '../../components/Timetable';
import { useGym, useMe, useMyCheckIns, usePayments, useWorkoutLogs } from '../../data/queries';
import type { User } from '../../data/types';
import { formatDate, formatMMK, membershipText } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';

/** Member "Me" tab: profile, membership and payments, stats, gym contact, settings. */
export default function MemberMe() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: me } = useMe();
  const { data: gym } = useGym();
  const { data: payments = [] } = usePayments(me?.id);
  const { data: logs = [] } = useWorkoutLogs();
  const { data: checkIns = [] } = useMyCheckIns();
  const [editing, setEditing] = useState(false);

  return (
    <IonPage>
      <TabHeader title={t('tabs.me')} />
      <IonContent fullscreen>
        <LargeTitle title={t('tabs.me')} />
        {me && (
          <>
            <div className="card">
              <div className="row">
                <div className="avatar-lg">{me.name.slice(0, 1)}</div>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{me.name}</div>
                  <div className="muted">{me.phone}</div>
                  {me.heightCm && <div className="muted" style={{ fontSize: 13 }}>{me.heightCm} {t('common.cm')}</div>}
                </div>
                <span className="spacer" />
                <IonButton fill="clear" size="small" aria-label={t('me.editProfile')} onClick={() => setEditing(true)}>
                  <IonIcon slot="icon-only" icon={createOutline} />
                </IonButton>
              </div>
            </div>

            <div className="stats">
              <div className="stat">
                <div className="stat-value">{logs.length}</div>
                <div className="stat-label">{t('me.workoutsDone')}</div>
              </div>
              <div className="stat">
                <div className="stat-value">{checkIns.length}</div>
                <div className="stat-label">{t('me.visits')}</div>
              </div>
            </div>

            <div className="card">
              <div className="row">
                <p className="card-title" style={{ margin: 0 }}>{t('members.membership')}</p>
                <span className="spacer" />
                <StatusBadge end={me.membershipEnd} pausedUntil={me.pausedUntil} />
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }}>{membershipText(t, me.membershipEnd)}</div>
              {me.membershipEnd && (
                <div className="muted">{t('members.endsOn', { date: formatDate(me.membershipEnd, lang) })}</div>
              )}
              <PausedNote member={me} />
            </div>

            <h2 className="section-title">{t('me.myPayments')}</h2>
            {payments.length === 0 ? (
              <div className="empty">{t('members.noPayments')}</div>
            ) : (
              <IonList inset>
                {payments.map((p) => (
                  <IonItem key={p.id}>
                    <IonLabel>
                      <h3>{formatMMK(p.amount)}</h3>
                      <p>{t(`pay.${p.method}`)} · {t('members.months', { count: p.months })}</p>
                    </IonLabel>
                    <IonNote slot="end">{formatDate(p.paidAt, lang)}</IonNote>
                  </IonItem>
                ))}
              </IonList>
            )}

            {gym && (
              <div className="card">
                <p className="card-title">{t('me.gym')}</p>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{gym.name}</div>
                <div className="muted">{gym.address}</div>
                <div style={{ marginTop: 10 }}>
                  <ContactButtons phone={gym.phone} />
                </div>
                <GymHoursLine />
              </div>
            )}

            <ProfileModal me={me} isOpen={editing} onClose={() => setEditing(false)} />
          </>
        )}
        <AccountSettings />
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}

function ProfileModal({ me, isOpen, onClose }: { me: User; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: '', phone: '', height: '' });

  useEffect(() => {
    if (isOpen) setForm({ name: me.name, phone: me.phone, height: me.heightCm ? String(me.heightCm) : '' });
  }, [isOpen, me]);

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const saved = await run(
      () =>
        api.updateMember(me.id, {
          name: form.name.trim(),
          phone: form.phone.trim(),
          heightCm: Number(form.height) > 0 ? Number(form.height) : undefined,
        }),
      { loading: 'toast.saving', success: 'toast.profileSaved' },
    );
    if (saved) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.7} breakpoints={[0, 0.7, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('me.editProfile')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('me.name')} labelPlacement="stacked" fill="outline" value={form.name}
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('me.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel" value={form.phone}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          <IonInput label={t('progress.height')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={form.height} onIonInput={(e) => setForm({ ...form, height: String(e.detail.value ?? '') })} />
        </div>
      </IonContent>
    </IonModal>
  );
}
