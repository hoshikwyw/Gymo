import { IonButton, IonIcon, IonLabel, IonSegment, IonSegmentButton, IonSelect, IonSelectOption } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGym, useMembers, useMyReferrals, useReferralReport } from '../data/queries';
import type { Gym, User } from '../data/types';
import { formatDate } from '../lib/dates';
import { useAction } from '../lib/notify';
import { isNative } from '../native';
import { useIsOwner } from '../store/session';
import { copy, gift, share } from '../lib/icons';

/** The day choices the owner has for the reward; 0 turns it off. */
const DAY_CHOICES = [0, 7, 14, 30];

/**
 * A member's "Bring a friend" card on Me: their code to share, the friends who came with it, and the
 * free days earned. Only while the gym gives a reward.
 */
export function ReferralCard() {
  const { t, i18n } = useTranslation();
  const { data: gym } = useGym();
  const { data } = useMyReferrals(!!gym?.referralDays);
  const { run, busy } = useAction();
  if (!gym?.referralDays || !data) return null;

  const text = () => {
    const words = t('referral.shareText', { gym: gym.name, code: data.joinCode, ref: data.code, count: data.days });
    // On the web the link opens the join form with both codes filled in; the phone app has no web address.
    if (isNative || !window.location.protocol.startsWith('http') || window.location.hostname === 'localhost') return words;
    const link = `${window.location.origin}/welcome?mode=join&code=${data.joinCode}&ref=${data.code}`;
    return `${words}\n${link}`;
  };
  const copyCode = () => run(() => navigator.clipboard.writeText(data.code), { success: 'toast.codeCopied' });
  const shareCode = async () => {
    if (!navigator.share) {
      await run(() => navigator.clipboard.writeText(text()), { success: 'toast.codeCopied' });
      return;
    }
    try {
      await navigator.share({ title: 'Gymo', text: text() });
    } catch {
      // The member closed the share sheet: nothing to report.
    }
  };

  return (
    <div className="card referral-card">
      <div className="row">
        <IonIcon icon={gift} className="referral-icon" aria-hidden="true" />
        <p className="card-title" style={{ margin: 0 }}>{t('referral.title')}</p>
      </div>
      <p className="referral-offer">{t('referral.offer', { count: data.days })}</p>
      <p className="muted" style={{ textAlign: 'center', margin: '8px 0 0' }}>{t('referral.yourCode')}</p>
      <div className="join-code" aria-label={t('referral.yourCode')}>{data.code}</div>
      <div className="row">
        <IonButton expand="block" fill="outline" style={{ flex: 1 }} disabled={busy} onClick={copyCode}>
          <IonIcon slot="start" icon={copy} />
          {t('more.copyCode')}
        </IonButton>
        <IonButton expand="block" style={{ flex: 1 }} onClick={() => void shareCode()}>
          <IonIcon slot="start" icon={share} />
          {t('referral.invite')}
        </IonButton>
      </div>
      {data.friends.length > 0 && (
        <>
          <p className="referral-earned">{t('referral.earned', { count: data.earned })}</p>
          <ul className="referral-friends">
            {data.friends.map((f) => (
              <li key={`${f.name}-${f.joinedAt}`}>
                <strong>{f.name}</strong>
                <span className="muted">
                  {f.days != null
                    ? t('referral.friendRewarded', { count: f.days })
                    : t('referral.friendWaiting', { date: formatDate(f.joinedAt, i18n.language) })}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The owner's setting in More: how many free days a member gets for each friend who pays. */
export function ReferralSettingCard({ gym }: { gym: Gym }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const days = gym.referralDays ?? 0;
  const choices = DAY_CHOICES.includes(days) ? DAY_CHOICES : [...DAY_CHOICES, days].sort((a, b) => a - b);
  const choose = (value: number) => {
    if (value === days || busy) return;
    void run(() => api.updateGym(gym.id, { referralDays: value }), {
      loading: 'toast.saving', success: value ? 'referral.turnedOn' : 'referral.turnedOff',
    });
  };
  return (
    <div className="card">
      <div className="row">
        <IonIcon icon={gift} className="referral-icon" aria-hidden="true" />
        <p className="card-title" style={{ margin: 0 }}>{t('referral.title')}</p>
      </div>
      <p className="muted" style={{ marginTop: 6 }}>{t('referral.settingHint')}</p>
      <IonSegment value={String(days)} onIonChange={(e) => choose(Number(e.detail.value))} aria-label={t('referral.title')}>
        {choices.map((d) => (
          <IonSegmentButton key={d} value={String(d)}>
            <IonLabel>{d ? t('referral.days', { count: d }) : t('referral.off')}</IonLabel>
          </IonSegmentButton>
        ))}
      </IonSegment>
    </div>
  );
}

/** Choose the member who brought someone; "Nobody" clears it. */
export function BroughtByPicker({ value, onChange, exclude, disabled }: {
  value: string | null; onChange: (memberId: string | null) => void; exclude?: string; disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { data: members = [] } = useMembers();
  const choices = members.filter((m) => m.id !== exclude).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <IonSelect
      label={t('referral.broughtBy')} labelPlacement="stacked" fill="outline" interface="action-sheet"
      cancelText={t('common.cancel')} value={value ?? ''} disabled={disabled}
      onIonChange={(e) => onChange(String(e.detail.value ?? '') || null)}
    >
      <IonSelectOption value="">{t('referral.nobody')}</IonSelectOption>
      {choices.map((m) => <IonSelectOption key={m.id} value={m.id}>{m.name}</IonSelectOption>)}
    </IonSelect>
  );
}

/** On a member's page at the front desk: who brought them (changeable while it still counts) and the friends they brought. */
export function ReferralDesk({ member }: { member: User }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: members = [] } = useMembers();
  const { run, busy } = useAction();
  const friends = members.filter((m) => m.referredBy === member.id);
  if (!gym?.referralDays && !member.referredBy && friends.length === 0) return null;
  const set = (referrerId: string | null) => {
    if (referrerId === (member.referredBy ?? null)) return;
    void run(() => api.setReferrer(member.id, referrerId), { loading: 'toast.saving', success: 'referral.saved' });
  };
  return (
    <div className="card">
      <div className="row">
        <IonIcon icon={gift} className="referral-icon" aria-hidden="true" />
        <p className="card-title" style={{ margin: 0 }}>{t('referral.title')}</p>
      </div>
      <div style={{ marginTop: 10 }}>
        <BroughtByPicker value={member.referredBy ?? null} onChange={set} exclude={member.id} disabled={busy} />
      </div>
      {friends.length > 0 && (
        <p className="muted" style={{ marginBottom: 0 }}>
          {t('referral.brought', { count: friends.length, names: friends.map((f) => f.name).join(', ') })}
        </p>
      )}
    </div>
  );
}

/** The month's referrals in the owner's report: friends who joined, free days given, who brought the most. */
export function ReferralReportCard({ month }: { month: string }) {
  const { t } = useTranslation();
  const isOwner = useIsOwner();
  const { data } = useReferralReport(month, isOwner);
  if (!data || (data.joined === 0 && data.rewards === 0)) return null;
  return (
    <>
      <h2 className="section-title">{t('referral.title')}</h2>
      <div className="card pt-report referral-report">
        <div className="pt-report-totals">
          <div><strong>{data.joined}</strong><span className="muted">{t('referral.reportJoined', { count: data.joined })}</span></div>
          <div><strong>{data.days}</strong><span className="muted">{t('referral.reportDays', { count: data.days })}</span></div>
        </div>
        {data.top.length > 0 && (
          <ul>
            {data.top.map((x) => (
              <li key={x.memberId}>
                <strong>{x.name}</strong>
                <span className="muted">{t('referral.reportFriends', { count: x.friends })}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
