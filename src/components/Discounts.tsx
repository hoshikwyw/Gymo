import {
  IonButton, IonButtons, IonContent, IonHeader, IonInput, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import type { Discount, DiscountInput, DiscountKind } from '../data/types';
import { monthRange, spanDays } from '../lib/challenges';
import { todayKey } from '../lib/dates';
import { useAction } from '../lib/notify';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';

const blank = (): DiscountInput => ({ name: '', code: '', kind: 'percent', value: 10, ...monthRange(0), maxUses: null });
const fromDiscount = (d: Discount): DiscountInput => ({
  id: d.id, name: d.name, code: d.code ?? '', kind: d.kind, value: d.value, starts: d.starts, ends: d.ends, maxUses: d.maxUses,
});

/** The owner makes or changes a discount: name, percent or Kyats off, the days, everyone or a code, a limit. */
export function DiscountModal({ isOpen, discount, onClose }: { isOpen: boolean; discount?: Discount; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const gymId = useSession((s) => s.gymId) ?? '';
  const userId = useSession((s) => s.userId) ?? '';
  const [form, setForm] = useState<DiscountInput>(blank);
  const [withCode, setWithCode] = useState(false);
  const [limited, setLimited] = useState(false);
  const set = (patch: Partial<DiscountInput>) => setForm((f) => ({ ...f, ...patch }));
  const code = form.code.trim().toUpperCase();
  const span = spanDays(form.starts, form.ends);
  const valueOk = form.kind === 'percent' ? form.value >= 1 && form.value <= 90 : form.value >= 100 && form.value <= 10_000_000;
  const valid = form.name.trim().length > 0 && valueOk && span > 0 && span <= 367 && form.ends >= todayKey()
    && (!withCode || /^[A-Z0-9]{3,16}$/.test(code)) && (!limited || (form.maxUses ?? 0) >= 1);

  const open = () => {
    const f = discount ? fromDiscount(discount) : blank();
    setForm(f);
    setWithCode(!!f.code);
    setLimited(f.maxUses !== null);
  };
  const save = async () => {
    const input = { ...form, name: form.name.trim(), code: withCode ? code : '', maxUses: limited ? form.maxUses : null };
    const done = await run(() => api.saveDiscount(gymId, input, userId), { loading: 'toast.saving', success: 'discounts.saved' });
    if (done) onClose();
  };
  const kinds: DiscountKind[] = ['percent', 'amount'];

  return (
    <IonModal isOpen={isOpen} onWillPresent={open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(discount ? 'discounts.editTitle' : 'discounts.addTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack discount-form">
          <IonInput label={t('discounts.name')} labelPlacement="stacked" fill="outline" maxlength={40} value={form.name}
            placeholder={t('discounts.namePlaceholder')} data-testid="discount-name" onIonInput={(e) => set({ name: String(e.detail.value ?? '') })} />
          <div>
            <div className="field-label">{t('discounts.kind')}</div>
            <div className="chips" role="radiogroup" aria-label={t('discounts.kind')}>
              {kinds.map((k) => (
                <ChipButton key={k} selected={form.kind === k} onClick={() => set({ kind: k, value: k === 'percent' ? 10 : 5000 })}>{t(`discounts.${k}`)}</ChipButton>
              ))}
            </div>
            <IonInput label={form.kind === 'percent' ? '%' : 'Ks'} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              className="discount-value" value={form.value} data-testid="discount-value"
              onIonInput={(e) => set({ value: Math.max(0, Math.round(Number(e.detail.value) || 0)) })} />
          </div>
          <div className="closure-dates">
            <IonInput label={t('discounts.from')} labelPlacement="stacked" fill="outline" type="date" value={form.starts}
              data-testid="discount-from" onIonInput={(e) => set({ starts: String(e.detail.value ?? '') })} />
            <IonInput label={t('discounts.to')} labelPlacement="stacked" fill="outline" type="date" min={form.starts} value={form.ends}
              data-testid="discount-to" onIonInput={(e) => set({ ends: String(e.detail.value ?? '') })} />
          </div>
          <div>
            <div className="field-label">{t('discounts.who')}</div>
            <div className="chips" role="radiogroup" aria-label={t('discounts.who')}>
              <ChipButton selected={!withCode} onClick={() => setWithCode(false)}>{t('discounts.everyone')}</ChipButton>
              <ChipButton selected={withCode} onClick={() => setWithCode(true)}>{t('discounts.withCode')}</ChipButton>
            </div>
            {withCode && (
              <IonInput label={t('discounts.code')} labelPlacement="stacked" fill="outline" maxlength={16} autocapitalize="characters"
                spellcheck={false} autocomplete="off" className="discount-code" value={form.code} helperText={t('discounts.codeHint')}
                data-testid="discount-code" onIonInput={(e) => set({ code: String(e.detail.value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
            )}
          </div>
          <div>
            <div className="field-label">{t('discounts.limit')}</div>
            <div className="chips" role="radiogroup" aria-label={t('discounts.limit')}>
              <ChipButton selected={!limited} onClick={() => setLimited(false)}>{t('discounts.noLimit')}</ChipButton>
              <ChipButton selected={limited} onClick={() => { setLimited(true); if (!form.maxUses) set({ maxUses: 20 }); }}>{t('discounts.maxUses')}</ChipButton>
            </div>
            {limited && (
              <IonInput label={t('discounts.maxUses')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
                className="discount-value" value={form.maxUses ?? ''} data-testid="discount-max"
                onIonInput={(e) => set({ maxUses: Math.max(0, Math.round(Number(e.detail.value) || 0)) })} />
            )}
          </div>
          <IonButton expand="block" disabled={!valid || busy} onClick={() => void save()} data-testid="discount-save">{t('discounts.save')}</IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
