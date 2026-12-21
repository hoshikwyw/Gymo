import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { cameraOutline, lockClosedOutline, trashOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useProgressPhotos } from '../data/queries';
import type { ProgressPhoto } from '../data/types';
import { formatDate } from '../lib/dates';
import { compressImage } from '../lib/image';
import { useAction } from '../lib/notify';
import { useSession } from '../store/session';

/**
 * Private progress photos on the Body tab. Only the member can see them (enforced by the database
 * and storage rules), so people feel safe taking honest before/after shots.
 */
export default function ProgressPhotos() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const userId = useSession((s) => s.userId);
  const { data: photos = [] } = useProgressPhotos();
  const { run, busy } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<ProgressPhoto>();

  const onFile = async (file?: File) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    // One toast for shrinking and uploading. A bit larger than feed photos: body detail matters when comparing.
    await run(
      async () => api.addProgressPhoto({ memberId: userId!, photo: await compressImage(file, 1280, 0.8) }),
      { loading: 'toast.saving', success: 'toast.photoSaved' },
    );
  };

  const latest = photos[0];
  const first = photos[photos.length - 1];

  return (
    <div className="card">
      <p className="card-title">{t('progress.photosTitle')}</p>
      <p className="private-note">
        <IonIcon icon={lockClosedOutline} aria-hidden="true" />
        {t('progress.photosPrivate')}
      </p>

      {photos.length >= 2 && (
        <div className="compare" role="group" aria-label={t('progress.compare')}>
          {[first, latest].map((p, i) => (
            <button type="button" key={p.id} className="compare-side" onClick={() => setOpen(p)}>
              <img src={p.photo} alt={t('progress.photoOf', { date: formatDate(p.takenAt, lang) })} loading="lazy" />
              <span className="compare-label">
                <strong>{t(i === 0 ? 'progress.first' : 'progress.latest')}</strong> · {formatDate(p.takenAt, lang)}
              </span>
            </button>
          ))}
        </div>
      )}

      {photos.length === 0 ? (
        <p className="muted">{t('progress.photosEmpty')}</p>
      ) : (
        <div className="photo-grid">
          {photos.map((p) => (
            <button type="button" key={p.id} onClick={() => setOpen(p)}>
              <img src={p.photo} alt={t('progress.photoOf', { date: formatDate(p.takenAt, lang) })} loading="lazy" />
            </button>
          ))}
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      <IonButton expand="block" fill="outline" className="ion-margin-top" disabled={busy} onClick={() => fileRef.current?.click()}>
        <IonIcon slot="start" icon={cameraOutline} />
        {t('progress.addProgressPhoto')}
      </IonButton>
      <p className="muted" style={{ fontSize: 'var(--fs-caption)', marginBottom: 0 }}>{t('progress.photosTip')}</p>

      <PhotoViewer photo={open} onClose={() => setOpen(undefined)} />
    </div>
  );
}

function PhotoViewer({ photo, onClose }: { photo?: ProgressPhoto; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  // Keep showing the photo while the sheet slides away.
  const [shown, setShown] = useState(photo);
  if (photo && photo !== shown) setShown(photo);

  const remove = () =>
    presentAlert({
      header: t('progress.deletePhoto'),
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          handler: () =>
            void run(() => api.deleteProgressPhoto(shown!.id), { loading: 'toast.working', success: 'toast.photoDeleted' })
              .then((ok) => ok !== undefined && onClose()),
        },
      ],
    });

  return (
    <IonModal isOpen={!!photo} onDidDismiss={onClose} className="photo-viewer">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton color="danger" disabled={busy} onClick={remove} aria-label={t('progress.deletePhoto')}>
              <IonIcon slot="icon-only" icon={trashOutline} />
            </IonButton>
          </IonButtons>
          <IonTitle>{shown ? formatDate(shown.takenAt, i18n.language) : ''}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {shown && <img className="viewer-img" src={shown.photo} alt={t('progress.photoOf', { date: formatDate(shown.takenAt, i18n.language) })} />}
      </IonContent>
    </IonModal>
  );
}
