import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useMembershipTypes, useTypeReport } from '../data/queries';
import type { MembershipType, PricingOption } from '../data/types';
import { formatMMK, monthsText } from '../lib/dates';
import { toast, useAction } from '../lib/notify';
import ChipButton from './ChipButton';
import { Money } from './Tiles';
import { add, edit, trash, undo } from '../lib/icons';

const priceLine = (prices: PricingOption[]) => prices.map((p) => `${monthsText(p.months)} ${formatMMK(p.price)}`).join(' · ');

/**
 * Choose the membership type when renewing: Standard (the gym's own prices) or one of the owner's types.
 * Shows nothing while the gym has no types.
 */
export function TypePicker({ value, onChange }: { value: string | null; onChange: (typeId: string | null) => void }) {
  const { t } = useTranslation();
  const { data: types = [] } = useMembershipTypes();
  const sold = types.filter((k) => k.active);
  if (sold.length === 0) return null;
  const note = sold.find((k) => k.id === value)?.note;
  return (
    <div className="type-picker">
      <p className="card-title">{t('types.pick')}</p>
      <div className="chips">
        <ChipButton selected={value === null} onClick={() => onChange(null)}>{t('types.standard')}</ChipButton>
        {sold.map((k) => (
          <ChipButton key={k.id} selected={value === k.id} onClick={() => onChange(k.id)}>{k.name}</ChipButton>
        ))}
      </div>
      {note && <p className="muted type-note">{note}</p>}
    </div>
  );
}

/** The owner's membership types in More: add, change, take off or bring back. */
export function MembershipTypesCard({ gymId }: { gymId: string }) {
  const { t } = useTranslation();
  const { data: types = [] } = useMembershipTypes();
  // null: closed; 'new': adding; a type: changing it.
  const [open, setOpen] = useState<MembershipType | 'new' | null>(null);
  return (
    <div className="card membership-types">
      <div className="row">
        <p className="card-title" style={{ margin: 0 }}>{t('types.title')}</p>
        <span className="spacer" />
        <IonButton fill="outline" size="small" onClick={() => setOpen('new')}>
          <IonIcon slot="start" icon={add} />
          {t('types.add')}
        </IonButton>
      </div>
      {types.length === 0 ? (
        <p className="muted" style={{ marginBottom: 0 }}>{t('types.none')}</p>
      ) : (
        types.map((k) => (
          <button type="button" className={`type-row${k.active ? '' : ' off'}`} key={k.id} onClick={() => setOpen(k)}
            aria-label={`${t('common.edit')}: ${k.name}`}>
            <span className="type-row-text">
              <strong>{k.name}</strong>
              {!k.active && <span className="muted"> · {t('types.takenOff')}</span>}
              <span className="muted type-row-prices">{priceLine(k.prices)}</span>
            </span>
            <IonIcon icon={edit} aria-hidden="true" />
          </button>
        ))
      )}
      <TypeModal key={open === 'new' ? 'new' : open?.id ?? 'closed'} gymId={gymId} type={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function TypeModal({ gymId, type, onClose }: { gymId: string; type: MembershipType | 'new' | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const saved = type && type !== 'new' ? type : null;
  const [name, setName] = useState(saved?.name ?? '');
  const [note, setNote] = useState(saved?.note ?? '');
  const [prices, setPrices] = useState<PricingOption[]>(() => saved?.prices.map((p) => ({ ...p })) ?? [{ months: 1, price: 0 }]);
  const setPrice = (i: number, patch: Partial<PricingOption>) => setPrices((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const save = async (active?: boolean) => {
    const clean = prices.filter((p) => p.months > 0 || p.price > 0);
    if (!name.trim()) return void toast.warning(t('types.nameMissing'));
    if (clean.length === 0 || clean.some((p) => !Number.isInteger(p.months) || p.months < 1 || p.months > 36 || !Number.isInteger(p.price) || p.price <= 0)) {
      return void toast.warning(t('types.pricesInvalid'));
    }
    if (new Set(clean.map((p) => p.months)).size !== clean.length) return void toast.warning(t('types.monthsTwice'));
    const ok = await run(() => api.saveMembershipType(gymId, { name, note, prices: clean, active }, saved?.id), {
      loading: 'toast.saving', success: active ? 'types.broughtBack' : 'types.saved',
    });
    if (ok) onClose();
  };

  const remove = () =>
    saved && presentAlert({
      header: t('types.removeTitle', { name: saved.name }),
      message: t('types.removeAsk'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('types.remove'), role: 'destructive',
          handler: () => void run(() => api.removeMembershipType(saved.id), {
            loading: 'toast.working', success: (r) => t(r === 'archived' ? 'types.archived' : 'types.deleted'),
          }).then((ok) => ok && onClose()),
        },
      ],
    });

  return (
    <IonModal isOpen={!!type} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={1} breakpoints={[0, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(saved ? 'types.edit' : 'types.add')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={() => void save()}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('types.name')} labelPlacement="stacked" fill="outline" maxlength={40}
            placeholder={t('types.nameHint')} value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
          <IonInput label={t('types.note')} labelPlacement="stacked" fill="outline" maxlength={120}
            placeholder={t('types.noteHint')} value={note} onIonInput={(e) => setNote(e.detail.value ?? '')} />
          <p className="card-title" style={{ marginTop: 8 }}>{t('more.pricing')}</p>
          {prices.map((p, i) => (
            <div className="row" key={i}>
              <IonInput label={t('more.monthsLabel')} labelPlacement="stacked" fill="outline" type="number"
                inputmode="numeric" value={p.months || ''} style={{ flex: '0 0 90px' }}
                onIonInput={(e) => setPrice(i, { months: Number(e.detail.value) || 0 })} />
              <IonInput label={t('more.priceLabel')} labelPlacement="stacked" fill="outline" type="number"
                inputmode="numeric" value={p.price || ''}
                onIonInput={(e) => setPrice(i, { price: Number(e.detail.value) || 0 })} />
              <IonButton fill="clear" color="medium" aria-label={t('common.delete')} disabled={prices.length === 1}
                onClick={() => setPrices((list) => list.filter((_, j) => j !== i))}>
                <IonIcon slot="icon-only" icon={trash} />
              </IonButton>
            </div>
          ))}
          <IonButton fill="outline" size="small" onClick={() => setPrices((list) => [...list, { months: 0, price: 0 }])}>
            <IonIcon slot="start" icon={add} />
            {t('more.addPrice')}
          </IonButton>
          {saved && !saved.active && (
            <IonButton fill="outline" disabled={busy} onClick={() => void save(true)}>
              <IonIcon slot="start" icon={undo} />
              {t('types.bringBack')}
            </IonButton>
          )}
          {saved?.active && (
            <IonButton fill="clear" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trash} />
              {t('types.remove')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}

/** The month's membership income by type, in the owner's report. Only when some of it was sold as a type. */
export function TypeReportCard({ month, branch }: { month: string; branch: string | null }) {
  const { t } = useTranslation();
  const { data = [] } = useTypeReport(month, branch);
  if (!data.some((r) => r.typeId)) return null;
  const total = data.reduce((n, r) => n + r.amount, 0);
  return (
    <>
      <h2 className="section-title">{t('types.reportTitle')}</h2>
      <div className="card type-report">
        <ul>
          {data.map((r) => (
            <li key={r.typeId ?? 'standard'}>
              <div className="row">
                <strong>{r.name ?? t('types.standard')}</strong>
                <span className="spacer" />
                <Money text={formatMMK(r.amount)} />
              </div>
              <div className="type-report-bar" aria-hidden="true">
                <span style={{ width: `${total ? Math.round((r.amount / total) * 100) : 0}%` }} />
              </div>
              <span className="muted">{t('types.reportPayments', { count: r.payments })} · {t('types.reportMembers', { count: r.members })}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
