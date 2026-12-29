import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonNote,
  IonPage, IonSegment, IonSegmentButton, IonTextarea, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountSettings from '../../components/AccountSettings';
import ProfileModal from '../../components/ProfileModal';
import UserAvatar from '../../components/UserAvatar';
import { api } from '../../data/api';
import { useAnnouncements, useGym, useMe } from '../../data/queries';
import type { AnnouncementAudience, Gym } from '../../data/types';
import { formatMMK, timeAgo } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';
import { IconTile, SectionHead } from '../../components/Tiles';
import StaffCard from './StaffCard';
import GymPayToCard from './GymPayToCard';
import PtPackagesCard from './PtPackagesCard';
import { ReferralSettingCard } from '../../components/Referrals';
import { MembershipTypesCard } from '../../components/MembershipTypes';
import { DayPassSettingCard } from '../../components/DayPasses';
import { OwedSettingCard } from '../../components/Owed';
import { BirthdayGiftCard } from '../../components/Celebrations';
import { FamilyPricingCard } from '../../components/Families';
import GymModal from '../../components/GymModal';
import { useShareGymCode } from '../../lib/shareGymCode';
import { useSetupStore, useSetupSteps } from '../../lib/setup';
import { useNavigate } from 'react-router-dom';
import { subStatusColor, subscriptionState } from '../../lib/subscription';
import { storeRules } from '../../native';
import { add, branch, calendar, checkCircle, coin, copy, edit, qr, receipt, share, star, trash, upload } from '../../lib/icons';

/**
 * "More" tab: join code, check-in QR, prices and announcements. The owner also edits the gym,
 * timetable and prices, imports and exports data and manages staff; front-desk staff only see and share.
 */
export default function OwnerMore() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: announcements = [] } = useAnnouncements();
  const isOwner = useIsOwner();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const { data: me } = useMe();
  const [editingMe, setEditingMe] = useState(false);
  const [editingGym, setEditingGym] = useState(false);
  const [announcing, setAnnouncing] = useState(false);

  const copyCode = () =>
    run(() => navigator.clipboard.writeText(gym!.joinCode), { loading: 'toast.working', success: 'toast.codeCopied' });

  const shareCode = useShareGymCode();

  const removeAnnouncement = (id: string) =>
    presentAlert({
      header: t('common.delete'),
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          handler: () => void run(() => api.deleteAnnouncement(id), { success: 'toast.announcementDeleted' }),
        },
      ],
    });

  return (
    <IonPage>
      <TabHeader title={t('tabs.more')} />
      <IonContent fullscreen>
        <LargeTitle title={t('tabs.more')} plain />
        {me && (
          <>
            {/* Your own profile, like the first row of iOS Settings. */}
            <IonList inset className="my-profile">
              <IonItem button detail={false} onClick={() => setEditingMe(true)}>
                <UserAvatar slot="start" id={me.id} size={52} />
                <IonLabel>
                  <h2>{me.name}</h2>
                  <p>{t(`auth.${isOwner ? 'owner' : 'staff'}`)}</p>
                  <p>{me.phone}</p>
                </IonLabel>
                <IonIcon slot="end" icon={edit} aria-label={t('me.editProfile')} />
              </IonItem>
            </IonList>
            <ProfileModal me={me} isOpen={editingMe} onClose={() => setEditingMe(false)} />
          </>
        )}
        {gym && (
          <>
            <div className="hero">
              <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 700 }}>{gym.name}</div>
              <div style={{ opacity: 0.9 }}>{gym.address}</div>
              <div style={{ opacity: 0.9 }}>{gym.phone}</div>
            </div>

            <div className="card">
              <p className="card-title">{t('more.gymCode')}</p>
              <div className="join-code">{gym.joinCode}</div>
              <p className="muted" style={{ textAlign: 'center', marginTop: 0 }}>{t('more.gymCodeHint')}</p>
              <div className="row">
                <IonButton expand="block" fill="outline" style={{ flex: 1 }} disabled={busy} onClick={copyCode}>
                  <IonIcon slot="start" icon={copy} />
                  {t('more.copyCode')}
                </IonButton>
                <IonButton expand="block" style={{ flex: 1 }} onClick={shareCode}>
                  <IonIcon slot="start" icon={share} />
                  {t('more.share')}
                </IonButton>
              </div>
            </div>

            <IonList inset className="nav-list">
              {isOwner && <SetupRow gymId={gym.id} />}
              {isOwner && <SubscriptionRow gym={gym} />}
              <IonItem routerLink="/owner/more/checkin-qr" detail>
                <IconTile slot="start" icon={qr} tone="orange" />
                <IonLabel>{t('checkInQr.title')}</IonLabel>
              </IonItem>
              {isOwner && (
                <IonItem routerLink="/owner/more/branches" detail>
                  <IconTile slot="start" icon={branch} tone="red" />
                  <IonLabel>{t('branch.title')}</IonLabel>
                </IonItem>
              )}
              {isOwner && (
                <IonItem routerLink="/owner/more/timetable" detail>
                  <IconTile slot="start" icon={calendar} tone="blue" />
                  <IonLabel>{t('timetable.editorTitle')}</IonLabel>
                </IonItem>
              )}
              {isOwner && (
                <IonItem routerLink="/owner/more/payments" detail>
                  <IconTile slot="start" icon={coin} tone="amber" />
                  <IonLabel>{t('proof.title')}</IonLabel>
                </IonItem>
              )}
              {isOwner && (
                <IonItem routerLink="/owner/more/import" detail>
                  <IconTile slot="start" icon={upload} tone="purple" />
                  <IonLabel>{t('import.title')}</IonLabel>
                </IonItem>
              )}
              {isOwner && (
                <IonItem routerLink="/owner/more/export" detail>
                  <IconTile slot="start" icon={receipt} tone="green" />
                  <IonLabel>{t('export.title')}</IonLabel>
                </IonItem>
              )}
            </IonList>

            <div className="card">
              <div className="row">
                <p className="card-title" style={{ margin: 0 }}>{t('more.pricing')}</p>
                <span className="spacer" />
                {isOwner && (
                  <IonButton fill="outline" size="small" onClick={() => setEditingGym(true)}>
                    <IonIcon slot="start" icon={edit} />
                    {t('common.edit')}
                  </IonButton>
                )}
              </div>
              {gym.pricing.map((p) => (
                <div className="row price-row" key={p.months}>
                  <span>{p.months === 1 ? t('members.month') : t('members.months', { count: p.months })}</span>
                  <span className="spacer" />
                  <strong>{formatMMK(p.price)}</strong>
                </div>
              ))}
            </div>
            {isOwner && <MembershipTypesCard gymId={gym.id} />}
            {isOwner && <DayPassSettingCard />}
            {isOwner && <OwedSettingCard />}
            {isOwner && <FamilyPricingCard />}
            {isOwner && <BirthdayGiftCard />}
            {isOwner && <GymPayToCard gymId={gym.id} />}
            {isOwner && <PtPackagesCard gymId={gym.id} />}
            {isOwner && <ReferralSettingCard gym={gym} />}
          </>
        )}

        <SectionHead title={t('more.announcements')}>
          {isOwner && (
            <IonButton fill="outline" size="small" aria-label={`${t('common.add')}: ${t('more.newAnnouncement')}`} onClick={() => setAnnouncing(true)}>
              <IonIcon slot="start" icon={add} aria-hidden="true" />
              {t('common.add')}
            </IonButton>
          )}
        </SectionHead>
        {announcements.length === 0 ? (
          <div className="empty">{t('more.noAnnouncements')}</div>
        ) : (
          <IonList inset>
            {announcements.map((a) => (
              <IonItem key={a.id}>
                <IonLabel className="ion-text-wrap">
                  <h3>{a.title}</h3>
                  <p>{a.body}</p>
                  <IonNote style={{ fontSize: 'var(--fs-caption)' }}>
                    {t(`more.audience.${a.audience ?? 'everyone'}`)} · {timeAgo(a.createdAt)}
                  </IonNote>
                </IonLabel>
                {isOwner && (
                  <IonButton slot="end" fill="clear" color="medium" aria-label={t('common.delete')} onClick={() => removeAnnouncement(a.id)}>
                    <IonIcon slot="icon-only" icon={trash} />
                  </IonButton>
                )}
              </IonItem>
            ))}
          </IonList>
        )}

        {isOwner && gym && <StaffCard gym={gym} />}

        <AccountSettings />
        <div style={{ height: 24 }} />

        {gym && <GymModal gym={gym} isOpen={editingGym} onClose={() => setEditingGym(false)} />}
        <AnnouncementModal isOpen={announcing} onClose={() => setAnnouncing(false)} />
      </IonContent>
    </IonPage>
  );
}

/** The Gymo plan row: its status at a glance, and the way to pay. */
/** Opens Home's first-day checklist again, while it is unfinished (even after the owner hid it). */
function SetupRow({ gymId }: { gymId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const steps = useSetupSteps();
  if (!steps || steps.every((s) => s.done)) return null;
  const open = () => {
    useSetupStore.getState().setHidden(gymId, false);
    navigate('/owner/dashboard');
  };
  return (
    <IonItem button detail onClick={open}>
      <IconTile slot="start" icon={checkCircle} tone="green" />
      <IonLabel>{t('setup.open')}</IonLabel>
      <IonNote slot="end">{steps.filter((s) => s.done).length}/{steps.length}</IonNote>
    </IonItem>
  );
}

function SubscriptionRow({ gym }: { gym: Gym }) {
  const { t } = useTranslation();
  const state = subscriptionState(gym);
  return (
    <IonItem routerLink="/owner/more/subscription" detail>
      <IconTile slot="start" icon={star} tone={state.status === 'locked' ? 'red' : 'orange'} />
      <IonLabel>
        <h3>{t('sub.title')}</h3>
        <p>{t('sub.planName', { plan: t(`sub.plans.${gym.plan}`) })}</p>
      </IonLabel>
      <IonBadge slot="end" color={subStatusColor[state.status]}>
        {state.status === 'locked' ? t('sub.status.locked') : `${storeRules && state.status === 'grace' ? t('sub.store.statusGrace') : t(`sub.status.${state.status}`)} · ${t('common.days', { count: state.daysLeft })}`}
      </IonBadge>
    </IonItem>
  );
}

function AnnouncementModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId)!;
  const { run, busy } = useAction();
  const [form, setForm] = useState({ title: '', body: '', audience: 'everyone' as AnnouncementAudience });

  const save = async () => {
    if (!form.title.trim() || !form.body.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const saved = await run(
      () => api.createAnnouncement({ gymId, title: form.title.trim(), body: form.body.trim(), audience: form.audience }),
      { loading: 'toast.saving', success: 'toast.announced' },
    );
    if (saved) {
      setForm({ title: '', body: '', audience: 'everyone' });
      onClose();
    }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.7} breakpoints={[0, 0.7, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('more.newAnnouncement')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('community.post')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <div>
            <p className="field-label" id="audience-label">{t('more.sendTo')}</p>
            <IonSegment aria-labelledby="audience-label" value={form.audience} data-testid="audience"
              onIonChange={(e) => setForm({ ...form, audience: e.detail.value as AnnouncementAudience })}>
              {(['everyone', 'members', 'staff'] as const).map((a) => (
                <IonSegmentButton key={a} value={a}><IonLabel>{t(`more.audience.${a}`)}</IonLabel></IonSegmentButton>
              ))}
            </IonSegment>
            <p className="muted field-hint">{t(`more.audienceHint.${form.audience}`)}</p>
          </div>
          <IonInput label={t('more.title')} labelPlacement="stacked" fill="outline" value={form.title}
            onIonInput={(e) => setForm({ ...form, title: String(e.detail.value ?? '') })} />
          <IonTextarea label={t('more.body')} labelPlacement="stacked" fill="outline" autoGrow rows={4} value={form.body}
            onIonInput={(e) => setForm({ ...form, body: String(e.detail.value ?? '') })} />
        </div>
      </IonContent>
    </IonModal>
  );
}
