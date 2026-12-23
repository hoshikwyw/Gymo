import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonPage, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { api } from '../../data/api';
import { useBranches, useGym } from '../../data/queries';
import type { Branch, BranchInput } from '../../data/types';
import i18n from '../../i18n';
import { useAction } from '../../lib/notify';
import { add, branch as branchIcon, info, trash } from '../../lib/icons';
import { useSession } from '../../store/session';
import { storeRules } from '../../native';

/**
 * The owner's branches. Every gym has one; more need the Multi-branch plan. A membership works at
 * every branch, each branch has its own check-in QR, and members and staff have a home branch.
 */
export default function Branches() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: branches = [], isPending, isError, refetch } = useBranches();
  // undefined: closed; null: adding a new one.
  const [editing, setEditing] = useState<Branch | null | undefined>(undefined);
  const canAdd = gym?.plan === 'multi' || branches.length === 0;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('branch.title')}</IonTitle>
          {canAdd && (
            <IonButtons slot="end">
              <IonButton aria-label={t('branch.add')} onClick={() => setEditing(null)}>
                <IonIcon slot="icon-only" icon={add} />
              </IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <p className="muted pad">{t('branch.onlyOne')}</p>
        {isPending ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : (
          <IonList inset className="branch-list">
            {branches.map((b) => (
              <IonItem key={b.id} button detail onClick={() => setEditing(b)}>
                <IconTile slot="start" icon={branchIcon} tone="orange" />
                <IonLabel className="ion-text-wrap">
                  <h3>{b.name}</h3>
                  {(b.address || b.phone) && <p>{[b.address, b.phone].filter(Boolean).join(' · ')}</p>}
                </IonLabel>
              </IonItem>
            ))}
          </IonList>
        )}

        {!isPending && !canAdd && (
          <div className="card branch-plan">
            <div className="row">
              <IonIcon icon={info} color="primary" aria-hidden="true" />
              <span>{t('branch.needPlan')}</span>
            </div>
            {/* The phone apps only show the plan's status, so they get no link to it here. */}
            {!storeRules && (
              <IonButton expand="block" fill="outline" routerLink="/owner/more/subscription">{t('branch.seePlan')}</IonButton>
            )}
          </div>
        )}
        {!isPending && canAdd && (
          <div className="pad">
            <IonButton expand="block" onClick={() => setEditing(null)}>
              <IonIcon slot="start" icon={add} />
              {t('branch.add')}
            </IonButton>
          </div>
        )}
        <div style={{ height: 24 }} />

        <BranchModal
          branch={editing} others={branches.filter((b) => b.id !== editing?.id)}
          onClose={() => setEditing(undefined)}
        />
      </IonContent>
    </IonPage>
  );
}

const EMPTY: BranchInput = { name: '', address: '', phone: '' };

function BranchModal({ branch, others, onClose }: { branch: Branch | null | undefined; others: Branch[]; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId)!;
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [form, setForm] = useState<BranchInput>(EMPTY);
  const [tried, setTried] = useState(false);
  const isNew = branch === null;
  const nameError = !form.name.trim() ? t('errors.fieldRequired') : undefined;

  const opened = () => {
    setForm(branch ? { name: branch.name, address: branch.address, phone: branch.phone } : EMPTY);
    setTried(false);
  };

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (nameError) return;
    const ok = await run(
      () => (branch ? api.updateBranch(branch.id, form) : api.addBranch(gymId, form)),
      { loading: 'toast.saving', success: isNew ? 'branch.added' : 'branch.saved' },
    );
    if (ok) onClose();
  };

  // Nothing is lost: its members, staff, visits and payments move to the branch the owner picks.
  const remove = () => {
    if (!branch) return;
    void presentAlert({
      header: t('branch.remove'),
      subHeader: t('branch.moveTo'),
      message: t('branch.removeAsk'),
      inputs: others.map((b, i) => ({ type: 'radio' as const, label: b.name, value: b.id, checked: i === 0 })),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('branch.remove'),
          role: 'destructive',
          handler: (moveTo: string) => {
            const to = others.find((b) => b.id === moveTo);
            if (!to) return false;
            void run(() => api.removeBranch(branch.id, to.id), {
              loading: 'toast.working',
              success: () => `${i18n.t('branch.removed')}. ${i18n.t('branch.moved', { name: to.name })}`,
            }).then((done) => done && onClose());
          },
        },
      ],
    });
  };

  return (
    <IonModal
      isOpen={branch !== undefined} onWillPresent={opened} onDidDismiss={onClose}
      expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{isNew ? t('branch.add') : t('branch.edit')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput
            label={t('branch.name')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="words"
            maxlength={80} value={form.name}
            className={tried && nameError ? 'ion-invalid ion-touched' : undefined} errorText={nameError}
            onIonInput={(e) => setForm((f) => ({ ...f, name: String(e.detail.value ?? '') }))}
          />
          <IonInput
            label={t('branch.address')} labelPlacement="stacked" fill="outline" autocomplete="off" maxlength={200}
            value={form.address} onIonInput={(e) => setForm((f) => ({ ...f, address: String(e.detail.value ?? '') }))}
          />
          <IonInput
            label={t('branch.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel" autocomplete="off"
            maxlength={40} placeholder="09 xxx xxx xxx"
            value={form.phone} onIonInput={(e) => setForm((f) => ({ ...f, phone: String(e.detail.value ?? '') }))}
          />
          {branch && others.length > 0 && (
            <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trash} />
              {t('branch.remove')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
