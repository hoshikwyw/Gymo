import {
  IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconTile } from './Tiles';
import { api } from '../data/api';
import { useGym } from '../data/queries';
import { trash } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { useSession } from '../store/session';

/** The "Delete account" row in Settings, and the sheet that explains what goes and asks to confirm. */
export function DeleteAccountItem() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IonItem button detail={false} onClick={() => setOpen(true)} className="delete-account">
        <IconTile slot="start" icon={trash} tone="red" />
        <IonLabel><h3>{t('account.delete')}</h3></IonLabel>
      </IonItem>
      <DeleteAccountSheet isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

function DeleteAccountSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { userId, role, logout } = useSession();
  const { data: gym } = useGym();
  const { run, busy } = useAction();
  const [typed, setTyped] = useState('');
  const isOwner = role === 'owner';
  const name = gym?.name ?? '';
  const matches = typed.trim() === name.trim() && name.trim() !== '';

  const remove = async () => {
    if (!userId) return;
    if (isOwner && !matches) {
      toast.warning(t('errors.gymNameMismatch'));
      return;
    }
    const done = await run(
      async () => {
        if (isOwner) await api.deleteMyGym(userId, typed);
        else await api.deleteMyAccount(userId);
        return true;
      },
      { loading: 'toast.working', success: 'account.deleted' },
    );
    if (!done) return;
    // Like logging out: set the URL first, the router remounts and reads it (see App.tsx).
    window.history.replaceState(null, '', '/welcome');
    logout();
    qc.clear();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={() => { setTyped(''); onClose(); }}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t(isOwner ? 'account.deleteGym' : 'account.delete')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack delete-sheet">
          <div className="delete-warning">
            <p>{t(isOwner ? 'account.ownerText' : role === 'staff' ? 'account.staffText' : 'account.memberText', { gym: name })}</p>
          </div>
          {role === 'member' && <p className="muted">{t('account.memberKeeps', { gym: name })}</p>}
          {isOwner && (
            <>
              <p className="muted">{t('account.ownerKeeps')}</p>
              <IonInput
                label={t('account.typeName')} labelPlacement="stacked" fill="outline" autocomplete="off" placeholder={name}
                value={typed} onIonInput={(e) => setTyped(e.detail.value ?? '')}
              />
            </>
          )}
          <IonButton expand="block" color="danger" disabled={busy || (isOwner && !matches)} onClick={() => void remove()}>
            {t('account.confirm')}
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
