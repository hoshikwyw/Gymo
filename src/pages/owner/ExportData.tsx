import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMemberActivity, useMembers, usePayments, usePlans } from '../../data/queries';
import type { Payment } from '../../data/types';
import { toCsv } from '../../lib/csv';
import { formatMMK, membershipStatus, todayKey } from '../../lib/dates';
import { saveTextFile, type SaveResult } from '../../lib/exportFile';
import { useAction } from '../../lib/notify';
import { coin, download, info, people } from '../../lib/icons';
import { useBranchView } from '../../lib/branches';
import { useTypeName } from '../../lib/membershipTypes';

type Period = 'thisMonth' | 'lastMonth' | 'thisYear' | 'all';
const PERIODS: Period[] = ['thisMonth', 'lastMonth', 'thisYear', 'all'];

/** yyyy-mm-dd in the phone's time zone: Excel reads it as a date and sorts it correctly. */
const day = (iso?: string | null) => (iso ? todayKey(new Date(iso)) : '');

/** Whether a payment falls in the period, by the phone's calendar. Also gives the period's file-name part. */
function period(p: Period, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const last = new Date(y, m - 1, 1);
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  switch (p) {
    case 'thisMonth': return { name: ym(now), has: (d: Date) => d.getFullYear() === y && d.getMonth() === m };
    case 'lastMonth': return { name: ym(last), has: (d: Date) => d.getFullYear() === last.getFullYear() && d.getMonth() === last.getMonth() };
    case 'thisYear': return { name: String(y), has: (d: Date) => d.getFullYear() === y };
    case 'all': return { name: 'all', has: () => true };
  }
}

/** Owner page: members and payments as CSV files for Excel or Google Sheets. */
export default function ExportData() {
  const { t } = useTranslation();
  const typeName = useTypeName();
  const { data: members = [] } = useMembers();
  const { data: payments = [] } = usePayments();
  const { data: plans = [] } = usePlans();
  const { data: activity = [] } = useMemberActivity();
  const { run, busy } = useAction();
  const [which, setWhich] = useState<Period>('thisMonth');
  // A Branch column only for gyms with several branches.
  const view = useBranchView();
  const withBranch = <T,>(row: T[], id?: string | null) => (view.multi ? [...row, view.nameOf(id)] : row);
  const branchHeader = (cols: string[]) => (view.multi ? [...cols, 'branch'] : cols);

  const range = period(which);
  const chosen = payments.filter((p) => range.has(new Date(p.paidAt)));
  const total = chosen.reduce((sum, p) => sum + p.amount, 0);

  const doneMessage = (r: SaveResult) =>
    t(r === 'downloaded' ? 'export.downloaded' : r === 'shared' ? 'export.shared' : 'export.cancelled');

  const exportMembers = () =>
    run(() => {
      const paid = new Map<string, number>();
      for (const p of payments) if (p.memberId) paid.set(p.memberId, (paid.get(p.memberId) ?? 0) + p.amount);
      const rows = members.map((m) => {
        const a = activity.find((x) => x.memberId === m.id);
        return withBranch<string | number>([
          m.name, m.phone, t(`status.${membershipStatus(m.membershipEnd, m.pausedUntil)}`), day(m.membershipEnd),
          plans.find((p) => p.id === m.planId)?.name ?? '', m.goal ?? '', day(m.createdAt),
          m.appLinked === undefined ? '' : t(m.appLinked ? 'common.yes' : 'common.no'),
          day(a?.lastVisit), a?.visits30d ?? 0, paid.get(m.id) ?? 0,
        ], m.branchId);
      });
      const header = branchHeader(['name', 'phone', 'status', 'ends', 'plan', 'goal', 'joined', 'app', 'lastVisit', 'visits30d', 'totalPaid'])
        .map((c) => t(`export.col.${c}`));
      return saveTextFile(`gymo-members-${todayKey()}.csv`, toCsv(header, rows));
    }, { loading: 'export.preparing', success: doneMessage });

  const exportPayments = () =>
    run(() => {
      const name = (p: Payment) => (p.memberId ? members.find((m) => m.id === p.memberId) : undefined);
      // Oldest first, like a ledger.
      const rows = [...chosen].sort((a, b) => a.paidAt.localeCompare(b.paidAt)).map((p) => withBranch([
        day(p.paidAt), name(p)?.name ?? t('export.removedMember'), name(p)?.phone ?? '',
        p.amount, p.owed || '', t(`pay.${p.method}`),
        p.months ?? (p.paysOff ? t('owed.part') : p.lockerMonths ? t('lockers.paymentWhat', { count: p.lockerMonths }) : t('pt.paymentWhat', { count: p.ptSessions })),
        p.months == null ? '' : p.familySize ? t('family.paymentWhat', { count: p.familySize }) : typeName(p.typeId) ?? t('types.standard'),
        p.method === 'cash' ? '' : t(p.proof ? 'common.yes' : 'common.no'),
        p.transactionNo ? { code: p.transactionNo } : '',
      ], p.branchId));
      const header = branchHeader(['date', 'name', 'phone', 'amount', 'owed', 'method', 'months', 'type', 'proof', 'number']).map((c) => t(`export.col.${c}`));
      return saveTextFile(`gymo-payments-${range.name}.csv`, toCsv(header, rows));
    }, { loading: 'export.preparing', success: doneMessage });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('export.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <p className="muted pad export-intro">{t('export.intro')}</p>

        <div className="card">
          <div className="row export-head">
            <IonIcon icon={people} color="primary" aria-hidden="true" />
            <p className="card-title">{t('export.members')}</p>
          </div>
          <p className="muted">{t('export.membersHint')}</p>
          <IonButton expand="block" disabled={busy || members.length === 0} onClick={exportMembers}>
            <IonIcon slot="start" icon={download} aria-hidden="true" />
            {t('export.membersButton', { count: members.length })}
          </IonButton>
        </div>

        <div className="card">
          <div className="row export-head">
            <IonIcon icon={coin} color="primary" aria-hidden="true" />
            <p className="card-title">{t('export.payments')}</p>
          </div>
          {/* A 2×2 grid, not a segment: four labels do not fit one row, least of all in Burmese. */}
          <div className="export-periods" role="radiogroup" aria-label={t('export.payments')}>
            {PERIODS.map((p) => (
              <IonButton
                key={p} size="small" role="radio" aria-checked={which === p}
                fill={which === p ? 'solid' : 'outline'} color={which === p ? 'primary' : 'medium'}
                onClick={() => setWhich(p)}
              >
                {t(`export.${p}`)}
              </IonButton>
            ))}
          </div>
          <p className="export-summary" aria-live="polite">
            {t('export.paymentsSummary', { count: chosen.length, total: formatMMK(total) })}
          </p>
          <IonButton expand="block" disabled={busy || chosen.length === 0} onClick={exportPayments}>
            <IonIcon slot="start" icon={download} aria-hidden="true" />
            {t('export.paymentsButton')}
          </IonButton>
        </div>

        <p className="muted pad export-note">
          <IonIcon icon={info} aria-hidden="true" />
          {t('export.note')}
        </p>
      </IonContent>
    </IonPage>
  );
}
