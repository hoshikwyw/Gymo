import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useDayPassReport, useGym } from '../data/queries';
import type { DayPassOption } from '../data/types';
import { formatMMK } from '../lib/dates';
import { optionText } from '../lib/dayPasses';
import { add, edit, ticket, trash } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { Money } from './Tiles';

/** A pass being typed in: numbers as text, so a field can be empty while typing. */
type Draft = { name: string; visits: string; days: string; price: string };
const toDraft = (o: DayPassOption): Draft => ({ name: o.name, visits: String(o.visits), days: String(o.days), price: String(o.price) });
const EXAMPLES: Draft[] = [{ name: '', visits: '1', days: '1', price: '' }];

/** The owner's day passes in More: what the front desk sells to walk-in visitors. */
export function DayPassSettingCard() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const [open, setOpen] = useState(false);
  const options = gym?.dayPasses ?? [];
  return (
    <div className="card day-pass-settings">
      <div className="row">
        <p className="card-title" style={{ margin: 0 }}>{t('dayPass.title')}</p>
        <span className="spacer" />
        <IonButton fill="outline" size="small" onClick={() => setOpen(true)}>
          <IonIcon slot="start" icon={options.length ? edit : add} />
          {t(options.length ? 'common.edit' : 'dayPass.setUp')}
        </IonButton>
      </div>
      {options.length === 0 ? (
        <p className="muted" style={{ marginBottom: 0 }}>{t('dayPass.settingHint')}</p>
      ) : (
        <ul className="day-pass-option-list">
          {options.map((o) => (
            <li key={o.name}>
              <IonIcon icon={ticket} aria-hidden="true" />
              <span><strong>{o.name}</strong> · {formatMMK(o.price)}<br /><span className="muted">{optionText(o)}</span></span>
            </li>
          ))}
        </ul>
      )}
      <DayPassOptionsModal open={open} options={options} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Up to four passes: a name, visits, days and price each. */
export function DayPassOptionsModal({ open, options, onClose }: { open: boolean; options: DayPassOption[]; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={open} onDidDismiss={onClose}>
      {/* Keyed so the form starts from the saved passes each time it opens. */}
      {open && <OptionsForm key={JSON.stringify(options)} options={options} onClose={onClose} t={t} />}
    </IonModal>
  );
}

function OptionsForm({ options, onClose, t }: { options: DayPassOption[]; onClose: () => void; t: ReturnType<typeof useTranslation>['t'] }) {
  const { data: gym } = useGym();
  const [rows, setRows] = useState<Draft[]>(options.length ? options.map(toDraft) : EXAMPLES);
  const { run, busy } = useAction();
  const set = (i: number, field: keyof Draft, value: string) => setRows((r) => r.map((x, k) => (k === i ? { ...x, [field]: value } : x)));

  const save = async () => {
    const filled = rows.filter((r) => r.name.trim() || r.price.trim());
    const parsed = filled.map((r) => ({ name: r.name.trim(), visits: Number(r.visits), days: Number(r.days), price: Number(r.price) }));
    const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
    if (parsed.some((o) => !o.name || !whole(o.price, 1, 100_000_000) || !whole(o.visits, 1, 100) || !whole(o.days, 1, 365))) {
      toast.warning(t('dayPass.fillAll'));
      return;
    }
    if (parsed.some((o) => o.visits > o.days)) { toast.warning(t('dayPass.visitsDays')); return; }
    if (new Set(parsed.map((o) => o.name.toLowerCase())).size !== parsed.length) { toast.warning(t('dayPass.sameName')); return; }
    const ok = await run(() => api.setDayPassOptions(gym!.id, parsed), { loading: 'toast.saving', success: 'dayPass.saved' });
    if (ok) onClose();
  };

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('dayPass.title')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={() => void save()}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <p className="muted" style={{ marginTop: 0 }}>{t('dayPass.editHint')}</p>
        {rows.map((r, i) => (
          <div key={i} className="card stack day-pass-edit">
            <div className="row">
              <strong>{t('dayPass.passNo', { n: i + 1 })}</strong>
              <span className="spacer" />
              <IonButton fill="clear" color="danger" aria-label={t('common.delete')} onClick={() => setRows((x) => x.filter((_, k) => k !== i))}>
                <IonIcon slot="icon-only" icon={trash} />
              </IonButton>
            </div>
            <IonInput label={t('dayPass.passName')} labelPlacement="stacked" fill="outline" maxlength={40}
              placeholder={t('dayPass.passNameHint')} value={r.name} onIonInput={(e) => set(i, 'name', e.detail.value ?? '')} />
            <IonInput label={t('dayPass.priceKs')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" min={1}
              value={r.price} onIonInput={(e) => set(i, 'price', e.detail.value ?? '')} />
            <div className="row day-pass-numbers">
              <IonInput label={t('dayPass.visitsLabel')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" min={1}
                value={r.visits} onIonInput={(e) => set(i, 'visits', e.detail.value ?? '')} />
              <IonInput label={t('dayPass.daysLabel')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" min={1}
                value={r.days} onIonInput={(e) => set(i, 'days', e.detail.value ?? '')} />
            </div>
          </div>
        ))}
        {rows.length < 4 && (
          <IonButton expand="block" fill="outline" onClick={() => setRows((x) => [...x, { name: '', visits: '10', days: '60', price: '' }])}>
            <IonIcon slot="start" icon={add} />
            {t('dayPass.addPass')}
          </IonButton>
        )}
      </IonContent>
    </>
  );
}

/** The month's day passes in the owner's report. Only once the gym sells them. */
export function DayPassReportCard({ month, branch }: { month: string; branch: string | null }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data } = useDayPassReport(month, branch);
  if (!data || (!gym?.dayPasses?.length && data.sold === 0)) return null;
  return (
    <>
      <h2 className="section-title">{t('dayPass.reportTitle')}</h2>
      <div className="card day-pass-report">
        <div className="row">
          <strong>{t('dayPass.reportSold', { count: data.sold })}</strong>
          <span className="spacer" />
          <Money text={formatMMK(data.income)} />
        </div>
        <p className="muted">{t('dayPass.reportVisits', { count: data.visits })} · {t('dayPass.reportVisitors', { count: data.visitors })}</p>
        <p className="day-pass-joined">{t('dayPass.reportJoined', { count: data.joined })}</p>
        {data.byPass.length > 1 && (
          <ul>
            {data.byPass.map((r) => (
              <li key={r.pass} className="row">
                <span>{r.pass} × {r.sold}</span>
                <span className="spacer" />
                <span>{formatMMK(r.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
