import { IonButton, IonButtons, IonContent, IonHeader, IonInput, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, backend } from '../data/api';
import type { User } from '../data/types';
import { toast, useAction } from '../lib/notify';

/** Edits your own name and phone, and for members their height. */
export default function ProfileModal({ me, isOpen, onClose }: { me: User; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const isMember = me.role === 'member';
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
          ...(isMember ? { heightCm: Number(form.height) > 0 ? Number(form.height) : undefined } : {}),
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
            helperText={backend === 'supabase' ? t('me.phoneHint') : undefined}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          {isMember && (
            <IonInput label={t('progress.height')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              value={form.height} onIonInput={(e) => setForm({ ...form, height: String(e.detail.value ?? '') })} />
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
