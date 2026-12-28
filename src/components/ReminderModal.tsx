import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonLabel, IonModal, IonSegment, IonSegmentButton,
  IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGym, useGymUsers, useReminders } from '../data/queries';
import type { Gym, ReminderChannel, User } from '../data/types';
import type { Lang } from '../i18n';
import { useAction } from '../lib/notify';
import { smsLink, viberLink } from '../lib/phone';
import { lastReminder, owedText, reminderLine, reminderText } from '../lib/reminder';
import { useSession } from '../store/session';
import { chat, clock, textMessage } from '../lib/icons';

/**
 * A ready-made renewal reminder, or (with `owed`) a reminder about what the member still owes. It goes
 * out from the phone's own SMS or Viber app (no SMS costs for the gym); Gymo records that it was sent
 * so the owner and front desk don't both chase.
 */
export default function ReminderModal({ member, owed, onClose }: { member: User | null; owed?: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  // Most members read Burmese; the sender can switch for those who prefer English.
  const [lang, setLang] = useState<Lang>('my');

  return (
    <IonModal isOpen={!!member} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.85} breakpoints={[0, 0.85, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t(owed ? 'owed.reminderTitle' : 'reminder.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {member && gym && (
          // Keyed so switching language or member starts again from the ready-made text.
          <ReminderForm key={`${member.id}-${lang}`} member={member} gym={gym} lang={lang} setLang={setLang} owed={owed} onSent={onClose} />
        )}
      </IonContent>
    </IonModal>
  );
}

function ReminderForm({ member, gym, lang, setLang, owed, onSent }: {
  member: User; gym: Gym; lang: Lang; setLang: (l: Lang) => void; owed?: number; onSent: () => void;
}) {
  const kind = owed ? 'owed' : 'renewal';
  const { t } = useTranslation();
  const userId = useSession((s) => s.userId)!;
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const { run, busy } = useAction();
  const [text, setText] = useState(() => (owed ? owedText(member, gym, lang, owed) : reminderText(member, gym, lang)));
  const last = lastReminder(reminders, member.id, kind);

  const send = async (channel: ReminderChannel) => {
    // Copy first, while the tap still counts as a user action for the clipboard.
    if (channel === 'viber') await navigator.clipboard?.writeText(text).catch(() => {});
    const logged = await run(() => api.logReminder(member.id, channel, userId, kind), {
      loading: 'toast.working',
      success: channel === 'viber' ? 'toast.reminderCopied' : 'toast.reminderSms',
    });
    if (!logged) return;
    onSent();
    window.location.href = channel === 'sms' ? smsLink(member.phone, text) : viberLink(member.phone);
  };

  return (
    <div className="stack reminder-form">
      <div>
        <strong>{member.name}</strong> <span className="muted">· {member.phone}</span>
      </div>
      {last && (
        <div className="row reminder-last">
          <IonIcon icon={clock} aria-hidden="true" />
          <span>{reminderLine(last, people)}</span>
        </div>
      )}
      <div>
        <p className="card-title" style={{ marginBottom: 6 }}>{t('reminder.language')}</p>
        <IonSegment value={lang} onIonChange={(e) => setLang(e.detail.value as Lang)}>
          <IonSegmentButton value="my"><IonLabel>မြန်မာ</IonLabel></IonSegmentButton>
          <IonSegmentButton value="en"><IonLabel>English</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>
      <IonTextarea
        label={t('reminder.message')} labelPlacement="stacked" fill="outline" autoGrow rows={6} value={text}
        onIonInput={(e) => setText(String(e.detail.value ?? ''))}
      />
      <IonButton expand="block" disabled={busy || !text.trim()} onClick={() => send('sms')}>
        <IonIcon slot="start" icon={textMessage} />
        {t('reminder.sendSms')}
      </IonButton>
      <IonButton expand="block" fill="outline" color="tertiary" disabled={busy || !text.trim()} onClick={() => send('viber')}>
        <IonIcon slot="start" icon={chat} />
        {t('reminder.viber')}
      </IonButton>
      <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-caption)' }}>{t('reminder.hint')}</p>
    </div>
  );
}
