import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonModal, IonPage, IonSegment, IonSegmentButton, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import UserAvatar from '../../components/UserAvatar';
import BranchPicker from '../../components/BranchPicker';
import { Money } from '../../components/Tiles';
import { api } from '../../data/api';
import { useGym, useGymUsers, useMembers, useReminders, useWinbackReport } from '../../data/queries';
import type { ComebackOffer, Gym, Reminder, ReminderChannel, User } from '../../data/types';
import type { Lang } from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { daysLeft, formatDate, formatMMK, isPaused, timeAgo, todayKey } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { smsLinkMany, viberLink } from '../../lib/phone';
import { offerRuns, offerWords, winbackText } from '../../lib/reminder';
import { useIsOwner, useSession } from '../../store/session';
import { chat, edit, gift, textMessage } from '../../lib/icons';

type Range = 'all' | '30' | '60' | '90';
const RANGES: Range[] = ['all', '30', '60', '90'];
/** How long ago a membership may have ended to be on the list. */
const LAPSED_DAYS = 90;

/** Days since a membership ended (1 = yesterday). */
const endedAgo = (m: User) => -daysLeft(m.membershipEnd);
const inRange = (ago: number, r: Range) => r === 'all' || (ago > Number(r) - 30 && ago <= Number(r));

/**
 * Members whose membership ended in the last 90 days: pick several and send them one message from the
 * phone's SMS or Viber, with the comeback offer while it runs. The owner sets the offer and sees who came back.
 */
export default function WinBack() {
  const { t, i18n } = useTranslation();
  const isOwner = useIsOwner();
  const { data: gym } = useGym();
  const { data: members = [], isPending, isError, refetch } = useMembers();
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const view = useBranchView();
  const [range, setRange] = useState<Range>('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [messaging, setMessaging] = useState(false);
  const [editingOffer, setEditingOffer] = useState(false);

  const lapsed = useMemo(() => members
    .filter((m) => view.inView(m) && m.membershipEnd && !isPaused(m.pausedUntil))
    .filter((m) => endedAgo(m) >= 1 && endedAgo(m) <= LAPSED_DAYS)
    .sort((a, b) => endedAgo(a) - endedAgo(b)), [members, view]);
  const shown = lapsed.filter((m) => inRange(endedAgo(m), range));
  const chosen = lapsed.filter((m) => picked.has(m.id));
  // The last win-back message since their membership ended (reminders come newest first).
  const sentLine = (r: Reminder) => {
    const name = people.find((x) => x.id === r.sentBy)?.name;
    return name ? t('winback.sent', { when: timeAgo(r.createdAt), name }) : t('winback.sentNoName', { when: timeAgo(r.createdAt) });
  };
  const lastMessage = (m: User) => reminders.find((r) => r.memberId === m.id && r.kind === 'winback' && r.createdAt > m.membershipEnd!);

  const toggle = (id: string, on: boolean) => setPicked((s) => {
    const next = new Set(s);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  const allShownPicked = shown.length > 0 && shown.every((m) => picked.has(m.id));
  const toggleAll = () => setPicked((s) => {
    const next = new Set(s);
    shown.forEach((m) => (allShownPicked ? next.delete(m.id) : next.add(m.id)));
    return next;
  });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('winback.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <BranchPicker />
        {isOwner && <WinbackNumbers />}
        {gym && <OfferCard gym={gym} canEdit={isOwner} onEdit={() => setEditingOffer(true)} />}

        {isPending ? <LoadingState /> : isError ? <ErrorState onRetry={() => void refetch()} /> : (
          <>
            <div className="pad">
              <IonSegment value={range} onIonChange={(e) => setRange(e.detail.value as Range)} aria-label={t('winback.endedWhen')}>
                {RANGES.map((r) => (
                  <IonSegmentButton key={r} value={r}>
                    <IonLabel>{r === 'all' ? t('winback.all', { count: lapsed.length }) : t(`winback.range${r}`)}</IonLabel>
                  </IonSegmentButton>
                ))}
              </IonSegment>
            </div>
            {shown.length === 0 ? (
              <EmptyState pose="thumbs-up">{t('winback.none')}</EmptyState>
            ) : (
              <>
                <div className="row pad winback-pick-all">
                  <span className="muted">{t('winback.hint')}</span>
                  <span className="spacer" />
                  <IonButton fill="clear" size="small" onClick={toggleAll}>{t(allShownPicked ? 'winback.pickNone' : 'winback.pickAll')}</IonButton>
                </div>
                <IonList inset className="winback-list">
                  {shown.map((m) => {
                    const last = lastMessage(m);
                    return (
                      <IonItem key={m.id}>
                        <IonCheckbox slot="start" checked={picked.has(m.id)} aria-label={m.name}
                          onIonChange={(e) => toggle(m.id, e.detail.checked)} />
                        <UserAvatar slot="start" id={m.id} size={36} />
                        <IonLabel>
                          <h3>{m.name}</h3>
                          <p>{t('winback.ended', { count: endedAgo(m), date: formatDate(m.membershipEnd!, i18n.language) })}</p>
                          {last && <p className="winback-sent">{sentLine(last)}</p>}
                        </IonLabel>
                      </IonItem>
                    );
                  })}
                </IonList>
              </>
            )}
            {/* Room for the Message button above the tab bar. */}
            <div style={{ height: chosen.length > 0 ? 96 : 24 }} />
          </>
        )}
        {/* A floating button like the other FABs: it rides above the floating tab bar. */}
        {chosen.length > 0 && (
          <IonFab slot="fixed" vertical="bottom" horizontal="center" className="winback-send">
            <IonButton shape="round" onClick={() => setMessaging(true)}>
              <IonIcon slot="start" icon={textMessage} />
              {t('winback.message', { count: chosen.length })}
            </IonButton>
          </IonFab>
        )}
      </IonContent>
      {gym && (
        <MessageModal gym={gym} members={messaging ? chosen : []} onClose={() => setMessaging(false)}
          onSent={() => { setMessaging(false); setPicked(new Set()); }} />
      )}
      {gym && <OfferModal key={editingOffer ? 'open' : 'closed'} gym={gym} isOpen={editingOffer} onClose={() => setEditingOffer(false)} />}
    </IonPage>
  );
}

/** This month's numbers for the owner: messaged, came back, what they paid. */
function WinbackNumbers() {
  const { t } = useTranslation();
  const { data } = useWinbackReport(todayKey().slice(0, 7));
  if (!data || data.messaged === 0) return null;
  return (
    <div className="card winback-numbers">
      <p className="card-title">{t('winback.thisMonth')}</p>
      <div className="pt-report-totals">
        <div><strong>{data.cameBack} / {data.messaged}</strong><span className="muted">{t('winback.cameBack')}</span></div>
        <div><strong><Money text={formatMMK(data.amount)} /></strong><span className="muted">{t('winback.theyPaid')}</span></div>
      </div>
    </div>
  );
}

function OfferCard({ gym, canEdit, onEdit }: { gym: Gym; canEdit: boolean; onEdit: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const runs = offerRuns(gym.comeback);
  return (
    <div className="card winback-offer">
      <div className="row">
        <IonIcon icon={gift} className="referral-icon" aria-hidden="true" />
        <p className="card-title" style={{ margin: 0 }}>{t('winback.offerTitle')}</p>
        <span className="spacer" />
        {canEdit && (
          <IonButton fill="outline" size="small" onClick={onEdit}>
            <IonIcon slot="start" icon={edit} />
            {t('common.edit')}
          </IonButton>
        )}
      </div>
      {runs ? (
        <p className="winback-offer-text">
          <strong>{offerWords(gym.comeback!, lang)}</strong>
          <span className="muted"> · {t('winback.offerUntil', { date: formatDate(gym.comeback!.until, lang) })}</span>
        </p>
      ) : (
        <p className="muted" style={{ marginBottom: 0 }}>{t(gym.comeback ? 'winback.offerEnded' : 'winback.offerNone')}</p>
      )}
    </div>
  );
}

function OfferModal({ gym, isOpen, onClose }: { gym: Gym; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const now = gym.comeback;
  const [kind, setKind] = useState<ComebackOffer['kind'] | 'off'>(now?.kind ?? 'days');
  const [value, setValue] = useState(now ? String(now.value) : '7');
  const [until, setUntil] = useState(now && now.until >= todayKey() ? now.until : '');

  const save = async () => {
    let offer: ComebackOffer | null = null;
    if (kind !== 'off') {
      const v = Number(value);
      const max = { percent: 90, amount: 10_000_000, days: 60 }[kind];
      if (!Number.isInteger(v) || v < 1 || v > max) return void toast.warning(t(`winback.valueInvalid.${kind}`));
      if (!until || until < todayKey()) return void toast.warning(t('winback.untilMissing'));
      offer = { kind, value: v, until };
    }
    const ok = await run(() => api.setComebackOffer(gym.id, offer), {
      loading: 'toast.saving', success: offer ? 'winback.offerSaved' : 'winback.offerOff',
    });
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('winback.offerTitle')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={() => void save()}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <p className="muted" style={{ margin: 0 }}>{t('winback.offerHint')}</p>
          <IonSegment value={kind} onIonChange={(e) => setKind(e.detail.value as typeof kind)}>
            {(['off', 'days', 'percent', 'amount'] as const).map((k) => (
              <IonSegmentButton key={k} value={k}><IonLabel>{t(`winback.kind.${k}`)}</IonLabel></IonSegmentButton>
            ))}
          </IonSegment>
          {kind !== 'off' && (
            <>
              <IonInput label={t(`winback.valueLabel.${kind}`)} labelPlacement="stacked" fill="outline" type="number"
                inputmode="numeric" value={value} onIonInput={(e) => setValue(e.detail.value ?? '')} />
              <IonInput label={t('winback.until')} labelPlacement="stacked" fill="outline" type="date" min={todayKey()}
                value={until} onIonInput={(e) => setUntil(e.detail.value ?? '')} />
            </>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}

/** One message to the members picked: by SMS (one message to all) or copied for Viber. Each is logged. */
function MessageModal({ gym, members, onClose, onSent }: { gym: Gym; members: User[]; onClose: () => void; onSent: () => void }) {
  const { t } = useTranslation();
  const [lang, setLang] = useState<Lang>('my');
  return (
    <IonModal isOpen={members.length > 0} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('winback.messageTitle', { count: members.length })}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {members.length > 0 && (
          // Keyed so switching language starts again from the ready-made text.
          <MessageForm key={lang} gym={gym} members={members} lang={lang} setLang={setLang} onSent={onSent} />
        )}
      </IonContent>
    </IonModal>
  );
}

function MessageForm({ gym, members, lang, setLang, onSent }: {
  gym: Gym; members: User[]; lang: Lang; setLang: (l: Lang) => void; onSent: () => void;
}) {
  const { t } = useTranslation();
  const userId = useSession((s) => s.userId)!;
  const { run, busy } = useAction();
  const one = members.length === 1 ? members[0] : undefined;
  const [text, setText] = useState(() => winbackText(gym, lang, one?.name));

  const send = async (channel: ReminderChannel) => {
    // Copy first, while the tap still counts as a user action for the clipboard.
    if (channel === 'viber') await navigator.clipboard?.writeText(text).catch(() => {});
    const logged = await run(() => api.logWinback(members.map((m) => m.id), channel, userId), {
      loading: 'toast.working',
      success: channel === 'viber' ? 'winback.copied' : 'winback.smsOpened',
    });
    if (!logged) return;
    onSent();
    if (channel === 'sms') window.location.href = smsLinkMany(members.map((m) => m.phone), text);
    else if (one) window.location.href = viberLink(one.phone);
  };

  return (
    <div className="stack reminder-form">
      <p className="winback-to">{members.map((m) => m.name).join(', ')}</p>
      <div>
        <p className="card-title" style={{ marginBottom: 6 }}>{t('reminder.language')}</p>
        <IonSegment value={lang} onIonChange={(e) => setLang(e.detail.value as Lang)}>
          <IonSegmentButton value="my"><IonLabel>မြန်မာ</IonLabel></IonSegmentButton>
          <IonSegmentButton value="en"><IonLabel>English</IonLabel></IonSegmentButton>
        </IonSegment>
      </div>
      <IonTextarea
        label={t('reminder.message')} labelPlacement="stacked" fill="outline" autoGrow rows={7} value={text}
        onIonInput={(e) => setText(String(e.detail.value ?? ''))}
      />
      <IonButton expand="block" disabled={busy || !text.trim()} onClick={() => void send('sms')}>
        <IonIcon slot="start" icon={textMessage} />
        {t('winback.sendSms', { count: members.length })}
      </IonButton>
      <IonButton expand="block" fill="outline" color="tertiary" disabled={busy || !text.trim()} onClick={() => void send('viber')}>
        <IonIcon slot="start" icon={chat} />
        {t(one ? 'reminder.viber' : 'winback.copyViber')}
      </IonButton>
      <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-caption)' }}>{t(one ? 'reminder.hint' : 'winback.manyHint')}</p>
    </div>
  );
}
