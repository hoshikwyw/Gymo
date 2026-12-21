import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonLabel, IonModal, IonSegment, IonSegmentButton,
  IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { cameraOutline, closeCircle, lockClosedOutline } from 'ionicons/icons';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import type { PostKind } from '../data/types';
import { compressImage } from '../lib/image';
import { KIND_ICONS, POST_KINDS } from '../lib/postKinds';
import { runAction, toast, useAction } from '../lib/notify';
import { useSession } from '../store/session';

/** Composer for a community post. `initial` pre-fills it, e.g. "Share to community" from the Progress tab. */
export default function PostModal({
  isOpen, onClose, initial,
}: { isOpen: boolean; onClose: () => void; initial?: { kind: PostKind; text: string } }) {
  const { t } = useTranslation();
  const { userId, gymId } = useSession();
  const { run, busy } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<PostKind>('general');
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();

  useEffect(() => {
    if (!isOpen) return;
    setKind(initial?.kind ?? 'general');
    setText(initial?.text ?? '');
    setPhoto(undefined);
  }, [isOpen, initial]);

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      setPhoto(await runAction(() => compressImage(file), { loading: 'toast.compressing', success: 'toast.photoReady' }));
    } catch {
      // Error toast already shown.
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const post = async () => {
    if (!text.trim() && !photo) {
      toast.warning(t('errors.required'));
      return;
    }
    const ok = await run(
      () => api.createPost({ gymId: gymId!, authorId: userId!, kind, text: text.trim(), photo }),
      { loading: 'toast.saving', success: 'toast.posted' },
    );
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('community.newPost')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={post}>{t('community.post')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonSegment value={kind} scrollable onIonChange={(e) => setKind(e.detail.value as PostKind)}>
            {POST_KINDS.map((k) => (
              <IonSegmentButton key={k} value={k}>
                <IonIcon icon={KIND_ICONS[k]} aria-hidden="true" />
                <IonLabel>{t(`kind.${k}`)}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
          <IonTextarea
            aria-label={t('community.whatsUp')}
            placeholder={t('community.whatsUp')}
            fill="outline"
            autoGrow
            rows={5}
            value={text}
            onIonInput={(e) => setText(String(e.detail.value ?? ''))}
          />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
          {photo ? (
            <div className="photo-preview">
              <img src={photo} alt="" />
              <IonButton fill="clear" color="light" aria-label={t('progress.removePhoto')} onClick={() => setPhoto(undefined)}>
                <IonIcon slot="icon-only" icon={closeCircle} />
              </IonButton>
            </div>
          ) : (
            <IonButton fill="outline" onClick={() => fileRef.current?.click()}>
              <IonIcon slot="start" icon={cameraOutline} />
              {t('community.addPhoto')}
            </IonButton>
          )}
          <p className="private-note">
            <IonIcon icon={lockClosedOutline} aria-hidden="true" />
            {t('community.onlyGym')}
          </p>
        </div>
      </IonContent>
    </IonModal>
  );
}
