import { IonBadge, IonButton, IonItem, IonLabel, IonList } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BarChart from '@gymo/components/BarChart';
import ChipButton from '@gymo/components/ChipButton';
import { EmptyState, ErrorState, LoadingState } from '@gymo/components/Mascot';
import { IconTile, Money, StatTile } from '@gymo/components/Tiles';
import { useSubscriptionPlans } from '@gymo/data/queries';
import { useAdminIncome } from '../queries';
import type { AdminGym, AdminIncomeMonth } from '@gymo/data/types';
import { ATTENTION_SHOWN, platformOverview, shortKs, type Attention } from '../adminStats';
import { MY_MONTHS, formatMMK, formatMonth } from '@gymo/lib/dates';
import { add, calendar, flag, hourglass, lock, people, trendUp } from '@gymo/lib/icons';
import { subStatusColor, type SubscriptionStatus } from '@gymo/lib/subscription';

/** How many months the income chart shows. */
const CHART_MONTHS = 6;

/** The first tab of the Gymo admin console: money, gyms and the gyms that need a call today. */
export default function Overview({ gyms, onOpenGym, onShowGyms }: {
  gyms: AdminGym[];
  onOpenGym: (id: string) => void;
  /** Opens the Gyms tab showing only gyms in this state. */
  onShowGyms: (status: SubscriptionStatus) => void;
}) {
  const { t } = useTranslation();
  const { data: plans = [] } = useSubscriptionPlans();
  const ov = platformOverview(gyms, plans);
  const sections = [
    { key: 'late', items: ov.late },
    { key: 'ending', items: ov.ending },
    { key: 'quiet', items: ov.quiet },
    { key: 'limit', items: ov.limit },
  ] as const;

  return (
    <div className="admin-overview">
      <div className="card admin-mrr">
        <p className="card-title">{t('admin.ov.monthly')}</p>
        <p className="admin-mrr-value"><Money text={formatMMK(ov.monthly)} /></p>
        <p className="muted admin-mrr-line">{t('admin.ov.paying', { count: ov.paying })}</p>
        {ov.monthlyLate > 0 && <p className="admin-warn admin-mrr-line">{t('admin.ov.lateMoney', { amount: formatMMK(ov.monthlyLate) })}</p>}
        <p className="muted admin-mrr-hint">{t('admin.ov.monthlyHint')}</p>
      </div>

      <div className="stats">
        <StatTile icon={hourglass} tone="purple" value={ov.status.trial} label={t('admin.ov.trial')} />
        <StatTile icon={add} tone="blue" value={ov.newThisMonth} label={t('admin.ov.newGyms')} />
        <StatTile
          icon={trendUp}
          tone="green"
          value={ov.conversion ? `${Math.round(ov.conversion.rate * 100)}%` : '–'}
          label={t('admin.ov.conversion')}
        />
        <StatTile
          icon={people}
          tone="orange"
          value={gyms.reduce((sum, g) => sum + g.activeMembers, 0).toLocaleString('en-US')}
          label={t('admin.ov.members')}
        />
      </div>
      <p className="muted pad admin-conversion">
        {ov.conversion ? t('admin.ov.conversionOf', ov.conversion) : t('admin.ov.noConversion')}
      </p>

      <IncomeChart />

      <h2 className="section-title">{t('admin.ov.status')}</h2>
      <div className="pad chips admin-status-chips">
        {(['trial', 'active', 'grace', 'locked'] as const).map((s) => (
          <ChipButton key={s} onClick={() => onShowGyms(s)}>
            <IonBadge color={subStatusColor[s]}>{ov.status[s]}</IonBadge>
            <span>{t(`sub.status.${s}`)}</span>
          </ChipButton>
        ))}
      </div>
      {ov.paying > 0 && (
        <>
          <p className="muted pad admin-plans-title">{t('admin.ov.plans')}</p>
          <div className="pad admin-plans">
            {plans.map((p) => (
              <div key={p.id} className="admin-plan">
                <strong>{ov.byPlan[p.id]}</strong>
                <span>{t(`sub.plans.${p.id}`)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">{t('admin.ov.attention')}</h2>
      {sections.every((s) => s.items.length === 0) ? (
        <EmptyState pose="thumbs-up">{t('admin.ov.allGood')}</EmptyState>
      ) : (
        sections.map((s) => s.items.length > 0 && (
          <AttentionList key={s.key} kind={s.key} items={s.items} onOpen={onOpenGym} />
        ))
      )}
    </div>
  );
}

function IncomeChart() {
  const { t, i18n: { language: lang } } = useTranslation();
  const income = useAdminIncome();
  if (income.isPending) return <LoadingState />;
  if (income.isError) return <ErrorState onRetry={() => void income.refetch()} />;
  const months: AdminIncomeMonth[] = income.data.slice(-CHART_MONTHS);
  const date = (m: AdminIncomeMonth) => new Date(`${m.month.slice(0, 10)}T12:00:00`);
  const name = (i: number) => formatMonth(date(months[i]), lang);
  const now = months.at(-1);

  return (
    <div className="card admin-income">
      <p className="card-title">{t('admin.ov.income')}</p>
      <BarChart
        values={months.map((m) => m.amount)}
        names={months.map((_, i) => name(i))}
        // Burmese month names are long: only the first and the last fit under the bars.
        showTick={(i) => lang !== 'my' || i === 0 || i === months.length - 1}
        tick={(i) => (lang === 'my' ? MY_MONTHS[date(months[i]).getMonth()] : date(months[i]).toLocaleDateString('en-GB', { month: 'short' }))}
        describe={(i) => t('admin.ov.incomeOf', { month: name(i), amount: formatMMK(months[i].amount), count: months[i].payments })}
        hint={now ? t('admin.ov.incomeOf', { month: name(months.length - 1), amount: formatMMK(now.amount), count: now.payments }) : t('admin.ov.incomeHint')}
        title={t('admin.ov.income')}
        nameHeader={t('admin.ov.month')}
        valueHeader={t('admin.ov.amount')}
        short={shortKs}
        full={formatMMK}
        left={36}
      />
      <p className="muted admin-income-hint">{t('admin.ov.incomeHint')}</p>
    </div>
  );
}

const ICONS = { late: lock, ending: calendar, quiet: flag, limit: trendUp } as const;
const TONES = { late: 'red', ending: 'amber', quiet: 'gray', limit: 'green' } as const;

function AttentionList({ kind, items, onOpen }: { kind: Attention['kind']; items: Attention[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, ATTENTION_SHOWN);

  const reason = (a: Attention) => {
    switch (a.kind) {
      case 'late':
        if (a.status === 'grace') return t('admin.ov.lateGrace', { count: a.days });
        return a.days === 0 ? t('admin.ov.lateLockedToday') : t('admin.ov.lateLocked', { count: a.days });
      case 'ending':
        if (a.days === 0) return t(a.trial ? 'admin.ov.endingTrialToday' : 'admin.ov.endingPaidToday');
        return t(a.trial ? 'admin.ov.endingTrial' : 'admin.ov.endingPaid', { count: a.days });
      case 'quiet':
        return t(a.never ? 'admin.ov.quietNever' : 'admin.ov.quietDays', { count: a.days });
      case 'limit': {
        const text = t('admin.ov.limitText', { active: a.gym.activeMembers, limit: a.limit });
        return a.next ? `${text} · ${t('admin.ov.limitNext', { plan: t(`sub.plans.${a.next}`) })}` : text;
      }
    }
  };

  return (
    <section className={`admin-attention admin-attention-${kind}`}>
      <div className="pad admin-attention-head">
        <IconTile icon={ICONS[kind]} tone={TONES[kind]} />
        <h3>{t(`admin.ov.${kind}`)}</h3>
        <IonBadge color="medium">{items.length}</IonBadge>
      </div>
      <p className="muted pad admin-attention-hint">{t(`admin.ov.${kind}Hint`)}</p>
      <IonList inset>
        {shown.map((a) => (
          <IonItem key={a.gym.id} button detail onClick={() => onOpen(a.gym.id)}>
            <IonLabel className="ion-text-wrap">
              <h3>{a.gym.name}</h3>
              <p>{a.gym.ownerName ?? '–'}{a.gym.ownerPhone ? ` · ${a.gym.ownerPhone}` : ''}</p>
              <p className={kind === 'late' ? 'admin-warn' : undefined}>{reason(a)}</p>
              {a.gym.pending && <p className="admin-warn">{t('admin.pendingMark')}</p>}
            </IonLabel>
          </IonItem>
        ))}
      </IonList>
      {items.length > ATTENTION_SHOWN && (
        <IonButton fill="clear" size="small" className="admin-show-all" onClick={() => setAll(!all)}>
          {all ? t('admin.ov.showLess') : t('admin.ov.showAll', { count: items.length })}
        </IonButton>
      )}
    </section>
  );
}
