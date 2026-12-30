import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonHeader, IonIcon, IonItem, IonLabel, IonList,
  IonModal, IonPage, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import ChipButton from '../../components/ChipButton';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import UserAvatar from '../../components/UserAvatar';
import { api } from '../../data/api';
import { useGym, useGymUsers, useMembers, useMissing, useMissingReport, useReminders } from '../../data/queries';
import type { Gym, MissingMember, Reminder, User } from '../../data/types';
import type { Lang } from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { formatDate, timeAgo, todayKey } from '../../lib/dates';
import { bell, chat, textMessage } from '../../lib/icons';
import { useAction } from '../../lib/notify';
import { smsLinkMany, viberLink } from '../../lib/phone';
import { missingText } from '../../lib/reminder';
import { useIsOwner, useSession } from '../../store/session';

/** The days the owner can pick, after which a paid-up member shows here. */
const DAY_CHOICES = [7, 10, 14, 21, 30];

interface Row { member: User; away: MissingMember }

/**
 * Paid-up members who have not come lately, longest away first: found while their membership still
 * runs, so the gym can bring them back before it ends. Pick several and send one message by SMS or
 * Viber, or a notification in the app. The owner picks after how many days and sees who came back.
 */
export default function Missing() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const isOwner = useIsOwner();
  const { data: gym } = useGym();
  const query = useMissing();
  const { data: members = [] } = useMembers();
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const view = useBranchView();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [messaging, setMessaging] = useState(false);
  const days = gym?.missingDays ?? 10;

  const rows = useMemo(() => (query.data ?? []).flatMap((away): Row[] => {
    const member = members.find((m) => m.id === away.memberId);
    return member && view.inView(member) ? [{ member, away }] : [];
  }), [query.data, members, view]);
  const chosen = rows.filter((r) => picked.has(r.member.id)).map((r) => r.member);
  // The last message to them since they last came (reminders come newest first).
  const lastMessage = (r: Row) => reminders.find((x) => x.memberId === r.member.id && x.kind === 'missing'
    && (!r.away.lastVisit || x.createdAt > r.away.lastVisit));
  const sentLine = (x: Reminder) => {
    const name = people.find((p) => p.id === x.sentBy)?.name;
    const how = t(`missing.via.${x.channel}`);
    return name ? t('missing.sent', { when: timeAgo(x.createdAt), name, how }) : t('missing.sentNoName', { when: timeAgo(x.createdAt), how });
  };
  const toggle = (id: string, on: boolean) => setPicked((s) => {
    const next = new Set(s);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.member.id));
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.member.id)));

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('missing.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        {isOwner && <MissingNumbers />}
        {isOwner && gym ? <DaysSetting gym={gym} /> : <p className="muted pad missing-intro">{t('missing.intro', { count: days })}</p>}

        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : rows.length === 0 ? (
          <EmptyState pose="thumbs-up">{t('missing.none', { count: days })}</EmptyState>
        ) : (
          <>
            <div className="row pad winback-pick-all">
              <span className="muted">{t('missing.count', { count: rows.length })}</span>
              <span className="spacer" />
              <IonButton fill="clear" size="small" onClick={toggleAll}>{t(allPicked ? 'winback.pickNone' : 'winback.pickAll')}</IonButton>
            </div>
            <IonList inset className="winback-list missing-list">
              {rows.map((r) => {
                const last = lastMessage(r);
                return (
                  <IonItem key={r.member.id} data-testid="missing-row">
                    <IonCheckbox slot="start" checked={picked.has(r.member.id)} aria-label={r.member.name}
                      onIonChange={(e) => toggle(r.member.id, e.detail.checked)} />
                    <UserAvatar slot="start" id={r.member.id} size={36} />
                    <IonLabel className="ion-text-wrap">
                      <h3>{r.member.name}</h3>
                      <p className="missing-away">
                        {r.away.lastVisit ? t('missing.lastCame', { count: r.away.days }) : t('missing.neverCame', { count: r.away.days })}
                      </p>
                      <p className="muted">{t('missing.paidUntil', { date: formatDate(r.member.membershipEnd!, i18n.language) })}</p>
                      {last && <p className="winback-sent">{sentLine(last)}</p>}
                    </IonLabel>
                  </IonItem>
                );
              })}
            </IonList>
          </>
        )}
        <div style={{ height: chosen.length > 0 ? 96 : 24 }} />
        {chosen.length > 0 && (
          <IonFab slot="fixed" vertical="bottom" horizontal="center" className="winback-send">
            <IonButton shape="round" onClick={() => setMessaging(true)} data-testid="missing-message">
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
    </IonPage>
  );
}

/** This month for the owner: members messaged, and how many came within 14 days. */
function MissingNumbers() {
  const { t } = useTranslation();
  const { data } = useMissingReport(todayKey().slice(0, 7));
  if (!data || data.messaged === 0) return null;
  return (
    <div className="card winback-numbers" data-testid="missing-numbers">
      <p className="card-title">{t('winback.thisMonth')}</p>
      <div className="pt-report-totals">
        <div><strong>{data.cameBack} / {data.messaged}</strong><span className="muted">{t('missing.cameBack')}</span></div>
      </div>
    </div>
  );
}

/** The owner picks after how many days away a paid-up member shows here. */
function DaysSetting({ gym }: { gym: Gym }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const now = gym.missingDays ?? 10;
  const pick = (days: number) => {
    if (days === now || busy) return;
    void run(() => api.setMissingDays(gym.id, days), { loading: 'toast.saving', success: () => t('missing.daysSaved', { count: days }) });
  };
  return (
    <div className="card missing-setting">
      <p className="card-title">{t('missing.after')}</p>
      <div className="chips" role="radiogroup" aria-label={t('missing.after')} data-testid="missing-days">
        {DAY_CHOICES.map((d) => (
          <ChipButton key={d} selected={d === now} onClick={() => pick(d)}>{t('missing.days', { count: d })}</ChipButton>
        ))}
      </div>
      <p className="muted missing-setting-hint">{t('missing.intro', { count: now })}</p>
    </div>
  );
}

/** One message to the members picked: one SMS to all, copied for Viber, or a notification in the app. Each is logged. */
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
        {members.length > 0 && <MessageForm key={lang} gym={gym} members={members} lang={lang} setLang={setLang} onSent={onSent} />}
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
  const [text, setText] = useState(() => missingText(gym, lang, one?.name));
  const withApp = members.filter((m) => m.appLinked);

  const send = async (channel: 'sms' | 'viber' | 'app') => {
    if (channel === 'viber') await navigator.clipboard?.writeText(text).catch(() => {});
    const to = channel === 'app' ? withApp : members;
    const logged = await run(() => api.logMissing(to.map((m) => m.id), channel, userId), {
      loading: 'toast.working',
      success: () => channel === 'app' ? t('missing.appSent', { count: to.length }) : t(channel === 'viber' ? 'winback.copied' : 'winback.smsOpened'),
    });
    if (!logged) return;
    onSent();
    if (channel === 'sms') window.location.href = smsLinkMany(members.map((m) => m.phone), text);
    else if (channel === 'viber' && one) window.location.href = viberLink(one.phone);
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
      <IonTextarea label={t('reminder.message')} labelPlacement="stacked" fill="outline" autoGrow rows={6} value={text}
        onIonInput={(e) => setText(String(e.detail.value ?? ''))} />
      <IonButton expand="block" disabled={busy || !text.trim()} onClick={() => void send('sms')} data-testid="missing-sms">
        <IonIcon slot="start" icon={textMessage} />
        {t('winback.sendSms', { count: members.length })}
      </IonButton>
      <IonButton expand="block" fill="outline" color="tertiary" disabled={busy || !text.trim()} onClick={() => void send('viber')}>
        <IonIcon slot="start" icon={chat} />
        {t(one ? 'reminder.viber' : 'winback.copyViber')}
      </IonButton>
      <IonButton expand="block" fill="outline" disabled={busy || withApp.length === 0} onClick={() => void send('app')} data-testid="missing-app">
        <IonIcon slot="start" icon={bell} />
        {t('missing.sendApp', { count: withApp.length })}
      </IonButton>
      <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-caption)' }}>
        {withApp.length === members.length ? t('missing.appHint')
          : t('missing.appSome', { count: members.length - withApp.length })}
      </p>
    </div>
  );
}
