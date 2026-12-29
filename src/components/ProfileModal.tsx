import { IonButton, IonButtons, IonContent, IonHeader, IonInput, IonModal, IonTitle, IonToolbar, useIonAlert } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import type { User } from '../data/types';
import { toast, useAction } from '../lib/notify';
import { isMyanmarMobile, phoneKey } from '../lib/phone';
import { BirthdayPicker } from './Celebrations';
import { AvatarButton } from './AvatarPicker';

/** Edits your own name and phone, and for members their height and birthday. The phone is also the login. */
export default function ProfileModal({ me, isOpen, onClose }: { me: User; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const isMember = me.role === 'member';
  const [form, setForm] = useState<{ name: string; phone: string; height: string; month: number | null; day: number | null }>(
    { name: '', phone: '', height: '', month: null, day: null });

  useEffect(() => {
    if (isOpen) {
      setForm({ name: me.name, phone: me.phone, height: me.heightCm ? String(me.heightCm) : '', month: me.birthMonth ?? null, day: me.birthDay ?? null });
    }
  }, [isOpen, me]);

  const submit = () => {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    if ((form.month === null) !== (form.day === null)) return void toast.warning(t('celebrate.needBoth'));
    if (phoneKey(form.phone) === phoneKey(me.phone)) return void save();
    if (!isMyanmarMobile(form.phone)) {
      toast.warning(t('errors.phoneInvalid'));
      return;
    }
    // A mistyped number would lock them out, so show it once more.
    void presentAlert({
      header: t('me.phoneConfirmTitle'),
      message: t('me.phoneConfirm', { phone: form.phone.trim().replace(/ /g, '\u00a0'), interpolation: { escapeValue: false } }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('me.phoneChange'), handler: () => void save() },
      ],
    });
  };

  const save = async () => {
    const saved = await run(
      () =>
        api.updateMember(me.id, {
          name: form.name.trim(),
          phone: form.phone.trim(),
          ...(isMember ? { heightCm: Number(form.height) > 0 ? Number(form.height) : undefined, birthMonth: form.month, birthDay: form.day } : {}),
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
            <IonButton strong disabled={busy} onClick={submit}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <div className="avatar-in-form"><AvatarButton person={me} size={80} /></div>
          <IonInput label={t('me.name')} labelPlacement="stacked" fill="outline" value={form.name}
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('me.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel" value={form.phone}
            helperText={t('me.phoneHint')}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          {isMember && (
            <IonInput label={t('progress.height')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              value={form.height} onIonInput={(e) => setForm({ ...form, height: String(e.detail.value ?? '') })} />
          )}
          {isMember && (
            <div>
              <p className="card-title" style={{ marginBottom: 6 }}>{t('celebrate.birthdayLabel')}</p>
              <BirthdayPicker month={form.month} day={form.day} onChange={(month, day) => setForm({ ...form, month, day })} />
              <p className="muted" style={{ margin: '6px 0 0', fontSize: 'var(--fs-caption)' }}>{t('celebrate.birthdayHint')}</p>
            </div>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
