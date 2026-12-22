import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import type { Gym, PricingOption } from '../data/types';
import { add, trash } from '../lib/icons';
import { toast, useAction } from '../lib/notify';

/** Edit the gym's name, address, phone and membership prices (owner). From More, and Home's checklist. */
export default function GymModal({ gym, isOpen, onClose }: { gym: Gym; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: '', address: '', phone: '' });
  const [pricing, setPricing] = useState<PricingOption[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm({ name: gym.name, address: gym.address, phone: gym.phone });
    setPricing(gym.pricing.map((p) => ({ ...p })));
  }, [isOpen, gym]);

  const save = async () => {
    const cleanPricing = pricing
      .filter((p) => p.months > 0 && p.price > 0)
      .sort((a, b) => a.months - b.months)
      // Keep one price per month count.
      .filter((p, i, all) => i === 0 || all[i - 1].months !== p.months);
    if (!form.name.trim() || cleanPricing.length === 0) {
      toast.warning(t('errors.required'));
      return;
    }
    const saved = await run(() => api.updateGym(gym.id, { ...form, pricing: cleanPricing }), {
      loading: 'toast.saving',
      success: 'toast.gymSaved',
    });
    if (saved) onClose();
  };

  const setPrice = (i: number, patch: Partial<PricingOption>) =>
    setPricing((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('more.editGym')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('more.gymName')} labelPlacement="stacked" fill="outline" value={form.name}
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('more.address')} labelPlacement="stacked" fill="outline" value={form.address}
            onIonInput={(e) => setForm({ ...form, address: String(e.detail.value ?? '') })} />
          <IonInput label={t('more.phone')} labelPlacement="stacked" fill="outline" type="tel" value={form.phone}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />

          <p className="card-title" style={{ marginTop: 12 }}>{t('more.pricing')}</p>
          {pricing.map((p, i) => (
            <div className="row" key={i}>
              <IonInput label={t('more.monthsLabel')} labelPlacement="stacked" fill="outline" type="number"
                inputmode="numeric" value={p.months} style={{ flex: '0 0 90px' }}
                onIonInput={(e) => setPrice(i, { months: Number(e.detail.value) || 0 })} />
              <IonInput label={t('more.priceLabel')} labelPlacement="stacked" fill="outline" type="number"
                inputmode="numeric" value={p.price}
                onIonInput={(e) => setPrice(i, { price: Number(e.detail.value) || 0 })} />
              <IonButton fill="clear" color="medium" aria-label={t('common.delete')}
                onClick={() => setPricing((list) => list.filter((_, j) => j !== i))}>
                <IonIcon slot="icon-only" icon={trash} />
              </IonButton>
            </div>
          ))}
          <IonButton fill="outline" size="small" onClick={() => setPricing((list) => [...list, { months: 1, price: 0 }])}>
            <IonIcon slot="start" icon={add} />
            {t('more.addPrice')}
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
