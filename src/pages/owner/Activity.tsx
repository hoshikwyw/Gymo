import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChipButton from '../../components/ChipButton';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { useActivity, useMembers } from '../../data/queries';
import type { Activity, ActivityKind } from '../../data/types';
import {
  ACTIVITY_FILTERS, activityByDay, activityPeople, activityTime, activityWords, filterActivity, groupOf, type ActivityFilter,
} from '../../lib/activity';
import { useBranchView } from '../../lib/branches';
import { formatDay, formatMonth, shiftMonth, todayKey } from '../../lib/dates';
import {
  bag, banknote, chevronLeft, chevronRight, coin, edit, key, pauseCircle, personAdd, phone, playCircle, receipt, trash, undo,
} from '../../lib/icons';

const ICONS: Record<ActivityKind, string> = {
  payment: banknote, owedPaid: coin, saleUndone: bag, ptUndone: undo, pause: pauseCircle, resume: playCircle,
  memberEdited: phone, memberRemoved: trash, passwordReset: key, expenseAdded: receipt, expenseChanged: edit,
  expenseDeleted: trash, guestIn: personAdd, cashClose: banknote,
};
const TONES = { money: 'green', days: 'blue', members: 'purple' } as const;

/**
 * Who did what: every payment, free day, undo and change the owner and front desk made, day by day,
 * with who did it. The front desk's risky ones (a lower price, an undone sale, a changed phone, a short
 * cash count) are marked "Check this". Owner only.
 */
export default function ActivityPage() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const thisMonth = todayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [person, setPerson] = useState<string | null>(null);
  const query = useActivity(month);
  const { data: members = [] } = useMembers();
  const view = useBranchView();
  const [y, m] = month.split('-').map(Number);
  const all = (query.data ?? []).filter((a) => !a.branchId || view.inView(a));
  const people = activityPeople(all);
  const shown = filterActivity(all, filter, person);
  const flagged = all.filter((a) => a.flagged).length;

  const row = (a: Activity) => {
    const words = activityWords(a, t);
    const linked = a.memberId && members.some((x) => x.id === a.memberId);
    return (
      <IonItem key={a.id} routerLink={linked ? `/owner/members/${a.memberId}` : undefined} detail={!!linked}
        className={a.flagged ? 'activity-row flagged' : 'activity-row'} data-testid="activity-row">
        <IconTile slot="start" icon={ICONS[a.kind] ?? edit} tone={a.flagged ? 'amber' : TONES[groupOf(a.kind)]} />
        <IonLabel className="ion-text-wrap">
          {a.flagged && <span className="activity-flag">{t('activity.check')}</span>}
          <h3>{words.title}</h3>
          {words.lines.map((l) => <p key={l}>{l}</p>)}
          <p className="muted activity-who">
            {[a.actorName, activityTime(a), view.multi && a.branchId ? view.nameOf(a.branchId) : ''].filter(Boolean).join(' · ')}
          </p>
        </IonLabel>
      </IonItem>
    );
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('activity.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries({ queryKey: ['activity'] }); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <p className="muted pad activity-intro">{t('activity.intro')}</p>

        <div className="month-switch pad">
          <IonButton fill="clear" aria-label={t('report.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
            <IonIcon slot="icon-only" icon={chevronLeft} />
          </IonButton>
          <strong aria-live="polite">{formatMonth(new Date(y, m - 1, 1), lang)}</strong>
          <IonButton fill="clear" aria-label={t('report.nextMonth')} disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
            <IonIcon slot="icon-only" icon={chevronRight} />
          </IonButton>
        </div>

        <div className="chips pad activity-filters" role="radiogroup" aria-label={t('activity.show')} data-testid="activity-filters">
          {ACTIVITY_FILTERS.map((f) => (
            <ChipButton key={f} selected={filter === f} onClick={() => setFilter(f)}>
              {f === 'flagged' && flagged > 0 ? `${t('activity.f.flagged')} · ${flagged}` : t(`activity.f.${f}`)}
            </ChipButton>
          ))}
        </div>
        {people.length > 1 && (
          <div className="chips pad activity-people" role="radiogroup" aria-label={t('activity.who')} data-testid="activity-people">
            <ChipButton selected={person === null} onClick={() => setPerson(null)}>{t('activity.everyone')}</ChipButton>
            {people.map((p) => (
              <ChipButton key={p.id} selected={person === p.id} onClick={() => setPerson(p.id)}>{p.name}</ChipButton>
            ))}
          </div>
        )}

        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : shown.length === 0 ? (
          <EmptyState pose="coach">{t(all.length === 0 ? 'activity.none' : 'activity.noneHere')}</EmptyState>
        ) : activityByDay(shown).map(({ day, items }) => (
          <div key={day}>
            <h2 className="section-title">{day === todayKey() ? t('common.today') : formatDay(day, lang)}</h2>
            <IonList inset className="activity-list">{items.map(row)}</IonList>
          </div>
        ))}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}
