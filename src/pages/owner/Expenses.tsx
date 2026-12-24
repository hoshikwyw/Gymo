import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonNote, IonPage, IonRefresher, IonRefresherContent, IonSelect, IonSelectOption, IonTitle, IonToggle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChipButton from '../../components/ChipButton';
import { Money } from '../../components/Tiles';
import { api } from '../../data/api';
import { useExpenses, useRecurringExpenses } from '../../data/queries';
import type { Expense, ExpenseCategory, RecurringExpense } from '../../data/types';
import i18n from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { formatDay, formatMMK, formatMonth, shiftMonth, todayKey } from '../../lib/dates';
import { EXPENSE_CATEGORIES, dayOfMonthText, monthlyDay } from '../../lib/expenses';
import { add, chevronLeft, chevronRight, download, repeat, trash } from '../../lib/icons';
import { toCsv } from '../../lib/csv';
import { saveTextFile } from '../../lib/exportFile';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';

/** What the form is open for: a new expense, one to change, or a monthly cost to change. */
type Editing = { kind: 'new' } | { kind: 'expense'; expense: Expense } | { kind: 'monthly'; cost: RecurringExpense } | null;

/** The owner's expenses, month by month, and the costs that come every month. */
export default function Expenses() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const thisMonth = todayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const { data: expenses = [] } = useExpenses(month);
  const { data: monthly = [] } = useRecurringExpenses();
  const view = useBranchView();
  const [editing, setEditing] = useState<Editing>(null);
  const shown = expenses.filter((e) => !view.current || e.branchId === view.current.id || !e.branchId);
  const total = shown.reduce((s, e) => s + e.amount, 0);
  const [y, m] = month.split('-').map(Number);
  const { run, busy } = useAction();
  // The month as a CSV file for Excel or the accountant: dates as yyyy-mm-dd so Excel sorts them.
  const download_ = () =>
    run(() => {
      const header = ['date', 'category', 'amount', 'note', 'monthly', ...(view.multi ? ['where'] : [])].map((c) => t(`expenses.col.${c}`));
      const rows = [...shown].reverse().map((e) => [
        e.spentOn, t(`expenses.cat.${e.category}`), e.amount, e.note, t(e.recurringId ? 'common.yes' : 'common.no'),
        ...(view.multi ? [e.branchId ? view.nameOf(e.branchId) : t('expenses.wholeGym')] : []),
      ]);
      return saveTextFile(`gymo-expenses-${month}.csv`, toCsv(header, rows));
    }, {
      loading: 'export.preparing',
      success: (r) => i18n.t(r === 'downloaded' ? 'export.downloaded' : r === 'shared' ? 'export.shared' : 'export.cancelled'),
    });
  const where = (branchId: string | null) => (view.multi ? ` · ${branchId ? view.nameOf(branchId) : t('expenses.wholeGym')}` : '');

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('expenses.title')}</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <div className="month-switch">
            <IonButton fill="outline" aria-label={t('report.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
              <IonIcon slot="icon-only" icon={chevronLeft} />
            </IonButton>
            <strong aria-live="polite">{formatMonth(new Date(y, m - 1, 1), lang)}</strong>
            <IonButton fill="outline" aria-label={t('report.nextMonth')} disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
              <IonIcon slot="icon-only" icon={chevronRight} />
            </IonButton>
          </div>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries({ queryKey: ['expenses'] }); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="card expenses-total">
          <p className="card-title">{t('expenses.spent')}</p>
          <div className="big-number"><Money text={formatMMK(total)} /></div>
          <p className="muted" style={{ margin: 0 }}>{t('expenses.count', { count: shown.length })}</p>
        </div>
        <div className="pad">
          <IonButton expand="block" onClick={() => setEditing({ kind: 'new' })}>
            <IonIcon slot="start" icon={add} aria-hidden="true" />{t('expenses.add')}
          </IonButton>
        </div>

        {shown.length === 0 ? (
          <div className="empty">{t('expenses.none')}</div>
        ) : (
          <IonList inset className="expense-list">
            {shown.map((e) => (
              <IonItem key={e.id} button detail={false} onClick={() => setEditing({ kind: 'expense', expense: e })}>
                <IonLabel>
                  <h3>{t(`expenses.cat.${e.category}`)}{e.note && <span className="muted"> · {e.note}</span>}</h3>
                  <p>
                    {formatDay(e.spentOn, lang)}{where(e.branchId)}
                    {e.recurringId && <> · <IonIcon icon={repeat} aria-hidden="true" className="inline-icon" />{t('expenses.monthlyMark')}</>}
                    {e.cashCloseId && <> · {t('expenses.drawerMark')}</>}
                  </p>
                </IonLabel>
                <IonNote slot="end" className="expense-amount">{formatMMK(e.amount)}</IonNote>
              </IonItem>
            ))}
          </IonList>
        )}

        {shown.length > 0 && (
          <div className="pad">
            <IonButton expand="block" fill="clear" disabled={busy} onClick={download_}>
              <IonIcon slot="start" icon={download} aria-hidden="true" />{t('expenses.download')}
            </IonButton>
          </div>
        )}

        <h2 className="section-title">{t('expenses.monthlyTitle')}</h2>
        {monthly.length === 0 ? (
          <p className="muted pad">{t('expenses.monthlyNone')}</p>
        ) : (
          <IonList inset className="monthly-costs">
            {monthly.map((r) => (
              <IonItem key={r.id} button detail={false} onClick={() => setEditing({ kind: 'monthly', cost: r })}>
                <IonLabel>
                  <h3>{t(`expenses.cat.${r.category}`)}{r.note && <span className="muted"> · {r.note}</span>}</h3>
                  <p>{dayOfMonthText(r.day)}{where(r.branchId)}</p>
                </IonLabel>
                <IonNote slot="end" className="expense-amount">{formatMMK(r.amount)}</IonNote>
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 24 }} />
        <ExpenseModal key={editing ? (editing.kind === 'new' ? 'new' : editing.kind === 'expense' ? editing.expense.id : editing.cost.id) : 'closed'}
          editing={editing} onClose={() => setEditing(null)} />
      </IonContent>
    </IonPage>
  );
}

function ExpenseModal({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId)!;
  const view = useBranchView();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const expense = editing?.kind === 'expense' ? editing.expense : null;
  const cost = editing?.kind === 'monthly' ? editing.cost : null;
  const start = expense ?? cost;
  const [category, setCategory] = useState<ExpenseCategory>(start?.category ?? 'rent');
  const [amount, setAmount] = useState(start ? String(start.amount) : '');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? todayKey());
  const [day, setDay] = useState(cost ? String(cost.day) : '');
  const [note, setNote] = useState(start?.note ?? '');
  const [branchId, setBranchId] = useState<string | null>(start ? start.branchId : view.current?.id ?? null);
  const [monthly, setMonthly] = useState(false);

  const save = async () => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) return void toast.warning(t('expenses.amountInvalid'));
    const base = { category, amount: n, note, branchId };
    if (cost) {
      const d = Number(day);
      if (!Number.isInteger(d) || d < 1 || d > 28) return void toast.warning(t('expenses.dayInvalid'));
      const ok = await run(() => api.updateRecurringExpense(cost.id, { ...base, day: d }), { loading: 'toast.saving', success: 'expenses.monthlySaved' });
      if (ok) onClose();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || spentOn > todayKey()) return void toast.warning(t('expenses.dateInvalid'));
    const ok = await run<Expense | RecurringExpense>(
      () => expense ? api.updateExpense(expense.id, { ...base, spentOn })
        : monthly ? api.addRecurringExpense(gymId, { ...base, day: monthlyDay(spentOn) })
          : api.addExpense(gymId, { ...base, spentOn }),
      {
        loading: 'toast.saving',
        success: () => i18n.t(expense ? 'expenses.saved' : monthly ? 'expenses.monthlyAdded' : 'expenses.added', { day: monthlyDay(spentOn) }),
      },
    );
    if (ok) onClose();
  };

  const remove = () =>
    presentAlert({
      header: t(cost ? 'expenses.stopTitle' : 'expenses.deleteTitle'),
      message: cost ? t('expenses.stopAsk') : undefined,
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t(cost ? 'expenses.stop' : 'common.delete'), role: 'destructive',
          handler: () => void run(
            () => cost ? api.deleteRecurringExpense(cost.id) : api.deleteExpense(expense!.id),
            { loading: 'toast.working', success: cost ? 'expenses.stopped' : 'expenses.deleted' },
          ).then((ok) => ok && onClose()),
        },
      ],
    });

  return (
    <IonModal isOpen={!!editing} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(cost ? 'expenses.editMonthly' : expense ? 'expenses.edit' : 'expenses.add')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <div className="chips" role="radiogroup" aria-label={t('expenses.category')}>
            {EXPENSE_CATEGORIES.map((c) => (
              <ChipButton key={c} selected={c === category} onClick={() => setCategory(c)}>{t(`expenses.cat.${c}`)}</ChipButton>
            ))}
          </div>
          <IonInput label={t('members.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={amount} onIonInput={(e) => setAmount(e.detail.value ?? '')} />
          {cost ? (
            <IonInput label={t('expenses.day')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              helperText={t('expenses.dayHint')} value={day} onIonInput={(e) => setDay(e.detail.value ?? '')} />
          ) : (
            <IonInput label={t('expenses.date')} labelPlacement="stacked" fill="outline" type="date" max={todayKey()}
              value={spentOn} onIonInput={(e) => setSpentOn(e.detail.value ?? '')} />
          )}
          <IonInput label={t('expenses.note')} labelPlacement="stacked" fill="outline" maxlength={200}
            placeholder={t('expenses.noteHint')} value={note} onIonInput={(e) => setNote(e.detail.value ?? '')} />
          {view.multi && (
            <IonSelect label={t('expenses.where')} labelPlacement="stacked" fill="outline" interface="action-sheet"
              cancelText={t('common.cancel')} value={branchId ?? ''} onIonChange={(e) => setBranchId((e.detail.value as string) || null)}>
              <IonSelectOption value="">{t('expenses.wholeGym')}</IonSelectOption>
              {view.branches.map((b) => <IonSelectOption key={b.id} value={b.id}>{b.name}</IonSelectOption>)}
            </IonSelect>
          )}
          {editing?.kind === 'new' && (
            <div>
              <IonItem lines="none" className="monthly-toggle">
                <IonToggle checked={monthly} onIonChange={(e) => setMonthly(e.detail.checked)}>{t('expenses.repeat')}</IonToggle>
              </IonItem>
              <p className="muted monthly-hint">{t('expenses.repeatHint', { day: monthlyDay(spentOn) })}</p>
            </div>
          )}
          {start && (
            <IonButton fill="clear" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trash} />{t(cost ? 'expenses.stop' : 'expenses.delete')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
