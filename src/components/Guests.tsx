import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGuestPasses, useGym, useMembers } from '../data/queries';
import type { GuestPass, User } from '../data/types';
import { daysLeft, formatDay, isPaused } from '../lib/dates';
import { PER_MONTH, cameThisMonth, newPassEnds, openPasses, passesLeft, usedDay } from '../lib/guests';
import { check, personAdd, share, ticket } from '../lib/icons';
import { useAction } from '../lib/notify';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';

/** The member invites a friend: name and phone, a pass for the next 7 days. */
function InviteGuestModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run, busy } = useAction();
  const gymId = useSession((s) => s.gymId) ?? '';
  const userId = useSession((s) => s.userId) ?? '';
  const [form, setForm] = useState({ name: '', phone: '' });
  const until = formatDay(newPassEnds(), lang);

  const save = async () => {
    const done = await run(() => api.inviteGuest(gymId, form, userId), { loading: 'toast.saving', success: 'guests.invited' });
    if (done) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onWillPresent={() => setForm({ name: '', phone: '' })} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('guests.inviteTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('guests.name')} labelPlacement="stacked" fill="outline" maxlength={60} autocomplete="off" value={form.name}
            data-testid="guest-name" onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('guests.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel" placeholder="09 xxx xxx xxx"
            value={form.phone} data-testid="guest-phone" onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          <p className="muted" style={{ margin: 0 }}>{t('guests.inviteHint', { date: until })}</p>
          <IonButton expand="block" disabled={busy || !form.name.trim() || !form.phone.trim()} onClick={() => void save()} data-testid="guest-save">
            {t('guests.send')}
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}

/** On the member's Today: free visits left this month, open passes to send or take back, friends who came. */
export function GuestCard({ me }: { me: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: gym } = useGym();
  const { data: list = [] } = useGuestPasses();
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const [inviting, setInviting] = useState(false);
  const perMonth = gym?.guestPasses ?? 0;
  if (!gym || perMonth === 0 || daysLeft(me.membershipEnd) < 0 || isPaused(me.pausedUntil)) return null;
  const mine = list.filter((x) => x.memberId === me.id);
  const open = openPasses(mine);
  const came = cameThisMonth(mine);
  const left = passesLeft(mine, me.id, perMonth);

  const send = async (x: GuestPass) => {
    const text = t('guests.shareText', { name: x.name, gym: gym.name, date: formatDay(x.expiresOn, lang) });
    if (!navigator.share) {
      await run(() => navigator.clipboard.writeText(text), { success: 'guests.shared' });
      return;
    }
    try {
      await navigator.share({ title: 'Gymo', text });
    } catch {
      // The member closed the share sheet: nothing to report.
    }
  };
  const takeBack = (x: GuestPass) => void presentAlert({
    header: t('guests.cancelTitle'), message: t('guests.cancelHint'),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      { text: t('guests.cancel'), role: 'destructive', handler: () => void run(() => api.cancelGuest(x.id, me.id), { loading: 'toast.saving', success: 'guests.cancelled' }) },
    ],
  });

  return (
    <div className="card guest-card" data-testid="guest-card">
      <div className="guest-head">
        <span className="guest-icon" aria-hidden="true"><IonIcon icon={personAdd} /></span>
        <div>
          <h3>{t('guests.cardTitle')}</h3>
          <p className="muted">{left > 0 ? t('guests.left', { count: left }) : t('guests.noneLeft')}</p>
        </div>
      </div>
      {open.map((x) => (
        <div key={x.id} className="guest-pass" data-testid="guest-pass">
          <IonIcon icon={ticket} aria-hidden="true" />
          <div className="guest-pass-text">
            <strong>{x.name}</strong>
            <span>{t('guests.until', { date: formatDay(x.expiresOn, lang) })}</span>
          </div>
          <IonButton size="small" fill="clear" onClick={() => void send(x)} aria-label={t('guests.share')}>
            <IonIcon slot="icon-only" icon={share} />
          </IonButton>
          <IonButton size="small" fill="clear" color="medium" onClick={() => takeBack(x)} data-testid="guest-cancel">{t('guests.cancel')}</IonButton>
        </div>
      ))}
      {came.map((x) => (
        <p key={x.id} className="guest-came"><IonIcon icon={check} aria-hidden="true" /> {x.name} · {t('guests.came', { date: formatDay(usedDay(x), lang) })}</p>
      ))}
      {open.length === 0 && came.length === 0 && <p className="guest-hint">{t('guests.cardHint')}</p>}
      {left > 0 && (
        <IonButton expand="block" fill="outline" onClick={() => setInviting(true)} data-testid="guest-invite">
          <IonIcon slot="start" icon={personAdd} aria-hidden="true" />{t('guests.invite')}
        </IonButton>
      )}
      <InviteGuestModal isOpen={inviting} onClose={() => setInviting(false)} />
    </div>
  );
}

/** The owner's setting: free guest visits a month per member, or off. */
export function GuestSetting() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const userId = useSession((s) => s.userId) ?? '';
  const { run } = useAction();
  if (!gym) return null;
  const now = gym.guestPasses ?? 0;
  const pick = (n: number) => n !== now && void run(() => api.setGuestPasses(gym.id, n, userId), { success: 'guests.saved' });
  return (
    <div className="card" data-testid="guest-setting">
      <p className="card-title" style={{ margin: 0 }}>{t('guests.perMonth')}</p>
      <div className="chips" role="radiogroup" aria-label={t('guests.perMonth')} style={{ marginTop: 10 }}>
        {PER_MONTH.map((n) => (
          <ChipButton key={n} selected={now === n} onClick={() => pick(n)}>{n === 0 ? t('guests.off') : String(n)}</ChipButton>
        ))}
      </div>
      <p className="muted" style={{ marginBottom: 0 }}>{t('guests.perMonthHint')}</p>
    </div>
  );
}

/** On an enquiry: who brought them. */
export function GuestOfLine({ memberId }: { memberId?: string | null }) {
  const { t } = useTranslation();
  const { data: members = [] } = useMembers();
  const m = memberId ? members.find((x) => x.id === memberId) : undefined;
  return m ? <p className="muted">{t('guests.guestOf', { name: m.name })}</p> : null;
}

