import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonLabel, IonModal, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGymUsers } from '../data/queries';
import { AVATAR_PACKS, colorsFor, faceValue, isLight, parseAvatar, type AvatarChoice } from '../lib/avatars';
import { camera, check, trash } from '../lib/icons';
import { squareImage } from '../lib/image';
import { toast, useAction } from '../lib/notify';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';
import UserAvatar from './UserAvatar';

/**
 * A big avatar with a camera badge that opens the picture picker. `self` changes the wording: the
 * front desk sets a member's picture ("a photo helps at check-in").
 */
export function AvatarButton({ person, size = 96, self = true }: { person: { id: string; name: string }; size?: number; self?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="avatar-edit" onClick={() => setOpen(true)} aria-label={t('avatar.change')} data-testid="avatar-edit">
        <UserAvatar id={person.id} size={size} animated />
        <span className="avatar-edit-badge" aria-hidden="true"><IonIcon icon={camera} /></span>
      </button>
      <AvatarPicker person={person} self={self} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

type Draft = { avatar: string | null; photoUrl?: string; choice: AvatarChoice | undefined };

/** Pick a library face and color, take or choose a photo, or go back to the automatic face. */
export function AvatarPicker({ person, self, isOpen, onClose }: {
  person: { id: string; name: string }; self: boolean; isOpen: boolean; onClose: () => void;
}) {
  const { t } = useTranslation();
  const userId = useSession((s) => s.userId);
  const { data: people } = useGymUsers();
  const saved = people?.find((p) => p.id === person.id);
  const { run, busy } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>({ avatar: null, choice: undefined });
  const [tab, setTab] = useState<'library' | 'photo'>('library');
  const [pack, setPack] = useState(AVATAR_PACKS[0].pack);
  const [color, setColor] = useState(colorsFor(AVATAR_PACKS[0].pack)[0]);

  const reset = () => {
    const now = parseAvatar(saved?.avatar);
    setDraft({ avatar: saved?.avatar ?? null, photoUrl: saved?.photoUrl, choice: undefined });
    setTab(now?.kind === 'photo' ? 'photo' : 'library');
    if (now?.kind === 'face') {
      setPack(now.id.split('/')[0]);
      setColor(now.color);
    }
  };

  const current = parseAvatar(draft.avatar);
  const pickFace = (id: string, c = color) => setDraft({ avatar: faceValue(id, c), choice: { kind: 'face', id, color: c } });
  const pickColor = (c: string) => {
    setColor(c);
    if (current?.kind === 'face' && current.id.startsWith(`${pack}/`)) pickFace(current.id, c);
  };
  // Each style has its own colors: switching keeps the color if the new style has it.
  const pickPack = (p: string) => {
    setPack(p);
    if (!colorsFor(p).includes(color)) setColor(colorsFor(p)[0]);
  };
  const colors = colorsFor(pack);
  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const photo = await squareImage(file);
      setDraft({ avatar: `photo:${photo}`, photoUrl: photo, choice: { kind: 'photo', photo } });
    } catch {
      toast.warning(t('errors.photo'));
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  const save = async () => {
    if (draft.choice === undefined || !userId) return onClose();
    const ok = await run(() => api.setAvatar(person.id, draft.choice ?? null, userId), { loading: 'toast.saving', success: 'avatar.saved' });
    if (ok !== undefined) onClose();
  };

  const faces = AVATAR_PACKS.find((p) => p.pack === pack)?.faces ?? [];
  return (
    <IonModal isOpen={isOpen} onWillPresent={reset} onDidDismiss={onClose} className="avatar-picker">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('avatar.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy || draft.choice === undefined} onClick={() => void save()} data-testid="avatar-save">{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="avatar-preview">
          <UserAvatar id={person.id} size={112} avatar={draft.avatar} photoUrl={draft.photoUrl} />
          <strong>{person.name}</strong>
        </div>
        <IonSegment value={tab} onIonChange={(e) => setTab(e.detail.value as 'library' | 'photo')}>
          <IonSegmentButton value="library"><IonLabel>{t('avatar.library')}</IonLabel></IonSegmentButton>
          <IonSegmentButton value="photo"><IonLabel>{t('avatar.photo')}</IonLabel></IonSegmentButton>
        </IonSegment>

        {tab === 'photo' ? (
          <div className="stack avatar-photo-tab">
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} data-testid="avatar-file" />
            <IonButton expand="block" onClick={() => fileRef.current?.click()}>
              <IonIcon slot="start" icon={camera} aria-hidden="true" />{t('avatar.takePhoto')}
            </IonButton>
            <p className="muted field-hint">{self ? t('avatar.photoHint') : t('avatar.deskHint', { name: person.name })}</p>
            {current?.kind === 'photo' && (
              <IonButton fill="outline" color="medium" expand="block" onClick={() => setDraft({ avatar: null, choice: null })}>
                <IonIcon slot="start" icon={trash} aria-hidden="true" />{t('avatar.removePhoto')}
              </IonButton>
            )}
          </div>
        ) : (
          <>
            <p className="field-label avatar-label">{t('avatar.style')}</p>
            <div className="chip-row avatar-packs" role="group" aria-label={t('avatar.style')}>
              {AVATAR_PACKS.map((p) => (
                <ChipButton key={p.pack} selected={pack === p.pack} onClick={() => pickPack(p.pack)}>{t(`avatar.pack.${p.pack}`)}</ChipButton>
              ))}
            </div>
            <p className="field-label avatar-label">{t('avatar.color')}</p>
            <div className="avatar-colors" role="group" aria-label={t('avatar.color')}>
              {colors.map((c, i) => (
                <button key={c} type="button" className={`avatar-color${color === c ? ' on' : ''}`} style={{ background: c, color: isLight(c) ? '#1c1c1e' : '#fff' }}
                  aria-label={t('avatar.colorN', { n: i + 1 })} aria-pressed={color === c} onClick={() => pickColor(c)}>
                  {color === c && <IonIcon icon={check} aria-hidden="true" />}
                </button>
              ))}
            </div>
            <div className="avatar-grid" data-testid="avatar-grid">
              {faces.map((f, i) => {
                const id = `${pack}/${f}`;
                const on = current?.kind === 'face' && current.id === id;
                return (
                  <button key={id} type="button" className={`avatar-face${on ? ' on' : ''}`} aria-pressed={on}
                    aria-label={t('avatar.faceN', { n: i + 1 })} data-face={id} onClick={() => pickFace(id)}>
                    <UserAvatar id={person.id} size={60} avatar={faceValue(id, color)} />
                  </button>
                );
              })}
            </div>
            <IonButton fill="clear" expand="block" onClick={() => setDraft({ avatar: null, choice: null })} data-testid="avatar-auto">
              {t('avatar.auto')}
            </IonButton>
          </>
        )}
      </IonContent>
    </IonModal>
  );
}
