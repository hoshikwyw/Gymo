import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../data/api';
import { useGymPayTo } from '../../data/queries';
import type { PayTo, PaymentMethod } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { edit } from '../../lib/icons';

const WALLETS: Exclude<PaymentMethod, 'cash'>[] = ['kbzpay', 'wavepay', 'ayapay'];

/** The gym's KBZPay, WavePay and AYA Pay accounts: where members pay when they renew in the app. */
export default function GymPayToCard({ gymId }: { gymId: string }) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useGymPayTo();
  const [editing, setEditing] = useState(false);

  return (
    <div className="card gym-pay-to">
      <div className="row">
        <p className="card-title" style={{ margin: 0 }}>{t('renew.accountsTitle')}</p>
        <span className="spacer" />
        <IonButton fill="outline" size="small" aria-label={`${t('common.edit')}: ${t('renew.accountsTitle')}`} onClick={() => setEditing(true)}>
          <IonIcon slot="start" icon={edit} />
          {t('common.edit')}
        </IonButton>
      </div>
      {accounts.length === 0 ? (
        <p className="muted" style={{ marginBottom: 0 }}>{t('renew.accountsNone')}</p>
      ) : (
        accounts.map((a) => (
          <div className="row price-row" key={a.method}>
            <span>{t(`pay.${a.method}`)}</span>
            <span className="spacer" />
            <span className="pay-to-account"><strong>{a.accountNo}</strong> <span className="muted">{a.accountName}</span></span>
          </div>
        ))
      )}
      <PayToModal gymId={gymId} saved={accounts} isOpen={editing} onClose={() => setEditing(false)} />
    </div>
  );
}

function PayToModal({ gymId, saved, isOpen, onClose }: { gymId: string; saved: PayTo[]; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const blank = () => Object.fromEntries(WALLETS.map((m) => {
    const a = saved.find((x) => x.method === m);
    return [m, { accountName: a?.accountName ?? '', accountNo: a?.accountNo ?? '' }];
  })) as Record<(typeof WALLETS)[number], { accountName: string; accountNo: string }>;
  const [form, setForm] = useState(blank);

  const save = async () => {
    const filled = WALLETS.map((m) => ({ method: m, accountName: form[m].accountName.trim(), accountNo: form[m].accountNo.trim() }));
    if (filled.some((a) => !a.accountName !== !a.accountNo)) return void toast.warning(t('renew.accountHalf'));
    const ok = await run(() => api.setGymPayTo(gymId, filled.filter((a) => a.accountName)), {
      loading: 'toast.saving', success: 'renew.accountsSaved',
    });
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onWillPresent={() => setForm(blank())} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('renew.accountsTitle')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <p className="muted" style={{ marginTop: 0 }}>{t('renew.accountsHint')}</p>
        {WALLETS.map((m) => (
          <fieldset key={m} className="pay-to-wallet">
            <legend>{t(`pay.${m}`)}</legend>
            <div className="stack">
              <IonInput
                label={t('renew.accountName')} labelPlacement="stacked" fill="outline" maxlength={80} autocomplete="off"
                value={form[m].accountName} onIonInput={(e) => setForm((f) => ({ ...f, [m]: { ...f[m], accountName: String(e.detail.value ?? '') } }))}
              />
              <IonInput
                label={t('renew.accountNo')} labelPlacement="stacked" fill="outline" maxlength={40} inputmode="tel" autocomplete="off"
                value={form[m].accountNo} onIonInput={(e) => setForm((f) => ({ ...f, [m]: { ...f[m], accountNo: String(e.detail.value ?? '') } }))}
              />
            </div>
          </fieldset>
        ))}
      </IonContent>
    </IonModal>
  );
}
