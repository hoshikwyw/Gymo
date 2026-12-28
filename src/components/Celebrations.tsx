import {
  IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonSegment,
  IonSegmentButton, IonSelect, IonSelectOption, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGym } from '../data/queries';
import type { Celebration, Gym, User } from '../data/types';
import i18n, { type Lang } from '../i18n';
import { birthdayOn, birthdayText, daysInMonth, greetingText, milestonesReached, occasionTitle, VISIT_MILESTONES } from '../lib/celebrations';
import { MY_MONTHS, todayKey } from '../lib/dates';
import { chat, gift, phone, star, textMessage } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { smsLink, viberLink } from '../lib/phone';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';
import { IconTile } from './Tiles';

const monthName = (m: number, lang: string) =>
  lang === 'my' ? MY_MONTHS[m - 1] : new Date(2000, m - 1, 1).toLocaleDateString('en-GB', { month: 'long' });

/** A birthday as month and day (no year). */
export function BirthdayPicker({ month, day, onChange }: {
  month: number | null; day: number | null; onChange: (month: number | null, day: number | null) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  return (
    <div className="row birthday-picker">
      <IonSelect
        label={t('celebrate.month')} labelPlacement="stacked" fill="outline" interface="action-sheet" cancelText={t('common.cancel')}
        value={month ?? undefined}
        onIonChange={(e) => {
          const m = Number(e.detail.value) || null;
          onChange(m, m && day && day > daysInMonth(m) ? daysInMonth(m) : day);
        }}
      >
        {Array.from({ length: 12 }, (_, i) => <IonSelectOption key={i} value={i + 1}>{monthName(i + 1, lang)}</IonSelectOption>)}
      </IonSelect>
      <IonSelect
        label={t('celebrate.day')} labelPlacement="stacked" fill="outline" interface="action-sheet" cancelText={t('common.cancel')}
        value={day ?? undefined} onIonChange={(e) => onChange(month, Number(e.detail.value) || null)}
      >
        {Array.from({ length: month ? daysInMonth(month) : 31 }, (_, i) => <IonSelectOption key={i} value={i + 1}>{i + 1}</IonSelectOption>)}
      </IonSelect>
    </div>
  );
}

/** On a member's page at the desk: their birthday, tap to set or change it. */
export function BirthdayRow({ member }: { member: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IonList inset className="birthday-row">
        <IonItem button detail onClick={() => setOpen(true)}>
          <IconTile slot="start" icon={gift} tone="purple" />
          <IonLabel>{t('celebrate.birthdayLabel')}</IonLabel>
          <span slot="end" className="muted">{birthdayText(member, lang) || t('celebrate.birthdayNone')}</span>
        </IonItem>
      </IonList>
      <BirthdayModal member={member} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

function BirthdayModal({ member, isOpen, onClose }: { member: User; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.5} breakpoints={[0, 0.5, 0.8]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('celebrate.birthdayLabel')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {isOpen && <BirthdayForm member={member} onDone={onClose} />}
      </IonContent>
    </IonModal>
  );
}

function BirthdayForm({ member, onDone }: { member: User; onDone: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [month, setMonth] = useState(member.birthMonth ?? null);
  const [day, setDay] = useState(member.birthDay ?? null);
  const save = async (m: number | null, d: number | null) => {
    if ((m === null) !== (d === null)) return void toast.warning(t('celebrate.needBoth'));
    const ok = await run(() => api.updateMember(member.id, { birthMonth: m, birthDay: d }), { loading: 'toast.saving', success: 'celebrate.birthdaySaved' });
    if (ok) onDone();
  };
  return (
    <div className="stack">
      <BirthdayPicker month={month} day={day} onChange={(m, d) => { setMonth(m); setDay(d); }} />
      <IonButton expand="block" disabled={busy} onClick={() => void save(month, day)}>{t('common.save')}</IonButton>
      {member.birthMonth && (
        <IonButton expand="block" fill="clear" color="danger" disabled={busy} onClick={() => void save(null, null)}>{t('celebrate.clear')}</IonButton>
      )}
    </div>
  );
}

/** The owner's birthday gift in More: free days the desk may add when greeting a birthday. */
export function BirthdayGiftCard() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { run, busy } = useAction();
  if (!gym) return null;
  const current = gym.birthdayGiftDays ?? 0;
  return (
    <div className="card birthday-gift">
      <p className="card-title">{t('celebrate.giftTitle')}</p>
      <p className="muted" style={{ marginTop: 0 }}>{t('celebrate.giftHint')}</p>
      <div className="chips">
        {[0, 3, 7, 14].map((d) => (
          <ChipButton key={d} selected={current === d}
            onClick={() => d !== current && !busy && void run(() => api.setBirthdayGift(gym.id, d), { loading: 'toast.saving', success: 'celebrate.giftSaved' })}>
            {d === 0 ? t('celebrate.giftOff') : t('celebrate.giftDays', { count: d })}
          </ChipButton>
        ))}
      </div>
    </div>
  );
}

/**
 * The greeting for one occasion: a ready message (Burmese or English) that goes out from the phone's
 * SMS or Viber, or a greeting in the app only. Gymo records it, sends the member a push and, on a
 * birthday, can add the owner's gift.
 */
export function GreetModal({ member, occasion, onClose }: { member?: User; occasion?: Celebration; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const [lang, setLang] = useState<Lang>('my');
  const open = !!member && !!occasion && !!gym;
  return (
    <IonModal isOpen={open} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.85} breakpoints={[0, 0.85, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('celebrate.greetTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {open && (
          <GreetForm key={`${member.id}-${occasion.kind}-${lang}`} member={member} occasion={occasion} gym={gym} lang={lang} setLang={setLang} onSent={onClose} />
        )}
      </IonContent>
    </IonModal>
  );
}

function GreetForm({ member, occasion, gym, lang, setLang, onSent }: {
  member: User; occasion: Celebration; gym: Gym; lang: Lang; setLang: (l: Lang) => void; onSent: () => void;
}) {
  const { t } = useTranslation();
  const userId = useSession((s) => s.userId)!;
  const { run, busy } = useAction();
  const giftDays = occasion.kind === 'birthday' ? gym.birthdayGiftDays ?? 0 : 0;
  const [gift, setGift] = useState(giftDays > 0);
  const [edited, setEdited] = useState<string>();
  const text = edited ?? greetingText(member, gym, occasion, lang, gift ? giftDays : 0);

  const send = async (channel: 'sms' | 'viber' | 'app') => {
    // Copy first, while the tap still counts as a user action for the clipboard.
    if (channel === 'viber') await navigator.clipboard?.writeText(text).catch(() => {});
    const done = await run(() => api.celebrate(member.id, { kind: occasion.kind, value: occasion.value, channel, gift }, userId), {
      loading: 'toast.working',
      success: channel === 'sms' ? 'celebrate.sentSms' : channel === 'viber' ? 'celebrate.sentViber' : () => i18n.t('celebrate.sentApp', { name: member.name }),
    });
    if (!done) return;
    onSent();
    if (channel !== 'app') window.location.href = channel === 'sms' ? smsLink(member.phone, text) : viberLink(member.phone);
  };

  return (
    <div className="stack greet-form">
      <div>
        <strong>{member.name}</strong> <span className="muted">· {occasionTitle(occasion.kind, occasion.value)}</span>
      </div>
      {giftDays > 0 && (
        <IonCheckbox className="greet-gift" checked={gift} labelPlacement="end" justify="start"
          onIonChange={(e) => { setGift(e.detail.checked); setEdited(undefined); }}>
          {t('celebrate.gift', { count: giftDays })}
        </IonCheckbox>
      )}
      <div>
        <p className="card-title" style={{ marginBottom: 6 }}>{t('reminder.language')}</p>
        <IonSegment value={lang} onIonChange={(e) => setLang(e.detail.value as Lang)}>
          <IonSegmentButton value="my"><IonLabel>မြန်မာ</IonLabel></IonSegmentButton>
          <IonSegmentButton value="en"><IonLabel>English</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>
      <IonTextarea
        label={t('reminder.message')} labelPlacement="stacked" fill="outline" autoGrow rows={5} value={text}
        onIonInput={(e) => setEdited(String(e.detail.value ?? ''))}
      />
      <IonButton expand="block" disabled={busy || !text.trim()} onClick={() => void send('sms')}>
        <IonIcon slot="start" icon={textMessage} />
        {t('reminder.sendSms')}
      </IonButton>
      <IonButton expand="block" fill="outline" color="tertiary" disabled={busy || !text.trim()} onClick={() => void send('viber')}>
        <IonIcon slot="start" icon={chat} />
        {t('reminder.viber')}
      </IonButton>
      {member.appLinked && (
        <>
          <IonButton expand="block" fill="outline" disabled={busy} onClick={() => void send('app')}>
            <IonIcon slot="start" icon={phone} />
            {t('celebrate.appOnly')}
          </IonButton>
          <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-caption)' }}>{t('celebrate.appOnlyHint')}</p>
        </>
      )}
    </div>
  );
}

/** On the member's Today tab, on their birthday. */
export function BirthdayCard({ me, gym }: { me: User; gym?: Gym }) {
  const { t } = useTranslation();
  if (!birthdayOn(me, todayKey())) return null;
  return (
    <div className="card birthday-card" role="status">
      <IonIcon icon={gift} aria-hidden="true" />
      <div>
        <h3>{t('celebrate.happyTitle', { name: me.name.split(' ').at(-1) })}</h3>
        <p>{t('celebrate.happyBody', { gym: gym?.name ?? '' })}</p>
      </div>
    </div>
  );
}

/** On the member's Me tab: the visit milestones reached and how far the next one is. */
export function MilestonesCard({ visits }: { visits: number }) {
  const { t } = useTranslation();
  const reached = milestonesReached(visits);
  const next = VISIT_MILESTONES.find((n) => n > visits);
  if (visits === 0) return null;
  return (
    <div className="card milestones-card">
      <p className="card-title">{t('celebrate.milestones')}</p>
      {reached.length > 0 && (
        <div className="milestone-badges">
          {reached.map((n) => (
            <span key={n} className="milestone-badge"><IonIcon icon={star} aria-hidden="true" />{t('celebrate.visits', { count: n })}</span>
          ))}
        </div>
      )}
      {next && <p className="muted" style={{ margin: reached.length ? '10px 0 0' : 0 }}>{t('celebrate.nextMilestone', { count: next - visits, left: next - visits, next: t('celebrate.visits', { count: next }) })}</p>}
    </div>
  );
}
