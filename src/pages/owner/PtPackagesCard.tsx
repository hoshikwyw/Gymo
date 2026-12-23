import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../data/api';
import { usePtPackages } from '../../data/queries';
import type { PtPackage } from '../../data/types';
import { formatMMK } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { add, edit, trash } from '../../lib/icons';
import { ptPackageLine } from '../../lib/pt';

/** The personal training packs the front desk sells, for example 10 sessions in 60 days. Owner only. */
export default function PtPackagesCard({ gymId }: { gymId: string }) {
  const { t } = useTranslation();
  const { data: packages = [] } = usePtPackages();
  // null: closed; 'new': adding; a pack: changing it.
  const [open, setOpen] = useState<PtPackage | 'new' | null>(null);

  return (
    <div className="card pt-packages">
      <div className="row">
        <p className="card-title" style={{ margin: 0 }}>{t('pt.packagesTitle')}</p>
        <span className="spacer" />
        <IonButton fill="outline" size="small" onClick={() => setOpen('new')}>
          <IonIcon slot="start" icon={add} />
          {t('pt.addPackage')}
        </IonButton>
      </div>
      {packages.length === 0 ? (
        <p className="muted" style={{ marginBottom: 0 }}>{t('pt.packagesNone')}</p>
      ) : (
        packages.map((k) => (
          <button type="button" className="row price-row pt-package-row" key={k.id} onClick={() => setOpen(k)}
            aria-label={`${t('common.edit')}: ${k.name}`}>
            <span>
              <strong>{k.name}</strong>
              <span className="muted"> · {ptPackageLine(k)}</span>
            </span>
            <span className="spacer" />
            <span>{formatMMK(k.price)}</span>
            <IonIcon icon={edit} aria-hidden="true" />
          </button>
        ))
      )}
      <PackageModal key={open === 'new' ? 'new' : open?.id ?? 'closed'} gymId={gymId} pack={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function PackageModal({ gymId, pack, onClose }: { gymId: string; pack: PtPackage | 'new' | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const saved = pack && pack !== 'new' ? pack : null;
  const [name, setName] = useState(saved?.name ?? '');
  const [sessions, setSessions] = useState(saved ? String(saved.sessions) : '10');
  const [price, setPrice] = useState(saved ? String(saved.price) : '');
  const [days, setDays] = useState(saved?.days ? String(saved.days) : '');

  const save = async () => {
    const n = Number(sessions);
    const p = Number(price);
    const d = days.trim() ? Number(days) : null;
    if (!name.trim() || !price.trim()) return void toast.warning(t('pt.packageMissing'));
    if (!Number.isInteger(n) || n < 1 || n > 100) return void toast.warning(t('pt.sessionsInvalid'));
    if (!Number.isInteger(p) || p < 0) return void toast.warning(t('pt.priceInvalid'));
    if (d !== null && (!Number.isInteger(d) || d < 1 || d > 730)) return void toast.warning(t('pt.daysInvalid'));
    const ok = await run(() => api.savePtPackage(gymId, { name, sessions: n, price: p, days: d }, saved?.id), {
      loading: 'toast.saving', success: 'pt.packageSaved',
    });
    if (ok) onClose();
  };

  const remove = () =>
    saved && presentAlert({
      header: t('pt.deletePackageTitle', { name: saved.name }),
      message: t('pt.deletePackageAsk'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'), role: 'destructive',
          handler: () => void run(() => api.deletePtPackage(saved.id), { loading: 'toast.working', success: 'pt.packageDeleted' })
            .then((ok) => ok && onClose()),
        },
      ],
    });

  return (
    <IonModal isOpen={!!pack} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(saved ? 'pt.editPackage' : 'pt.addPackage')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('pt.packageName')} labelPlacement="stacked" fill="outline" maxlength={60}
            placeholder={t('pt.packageNameHint')} value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
          <IonInput label={t('pt.sessions')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={sessions} onIonInput={(e) => setSessions(e.detail.value ?? '')} />
          <IonInput label={t('members.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={price} onIonInput={(e) => setPrice(e.detail.value ?? '')} />
          <IonInput label={t('pt.days')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            helperText={t('pt.daysHint')} value={days} onIonInput={(e) => setDays(e.detail.value ?? '')} />
          {saved && (
            <IonButton fill="clear" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trash} />
              {t('pt.deletePackage')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
