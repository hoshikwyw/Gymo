import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonNote, IonPage, IonRefresher, IonRefresherContent, IonSelect, IonSelectOption, IonTitle, IonToggle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { Money } from '../../components/Tiles';
import { api } from '../../data/api';
import { useCashCloses, useCashDrawer, useGymUsers } from '../../data/queries';
import type { CashClose, ExpenseCategory, PaidOut } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { NOTES, closeTime, differenceKind, notesTotal } from '../../lib/cash';
import { formatMMK, formatMonth, shiftMonth, todayKey } from '../../lib/dates';
import { EXPENSE_CATEGORIES } from '../../lib/expenses';
import { add, chevronLeft, chevronRight, trash, wifiOff } from '../../lib/icons';
import { useAction } from '../../lib/notify';
import { useOnline } from '../../lib/outbox';
import { useIsOwner, useSession } from '../../store/session';

/** "Matched", "5,000 Ks short" or "2,000 Ks over". */
function DifferenceBadge({ difference }: { difference: number }) {
  const { t } = useTranslation();
  const kind = differenceKind(difference);
  return (
    <span className={`cash-diff ${kind}`}>
      {kind === 'match' ? t('cash.matched') : t(`cash.${kind}`, { amount: formatMMK(Math.abs(difference)) })}
    </span>
  );
}

/**
 * The cash drawer: the front desk counts it at the end of a shift without seeing what it should hold,
 * then sees whether it matched. The owner sees what is in it now and every close, with who did it.
 */
export default function CashDrawer() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const isOwner = useIsOwner();
  const online = useOnline();
  const view = useBranchView();
  const thisMonth = todayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [y, m] = month.split('-').map(Number);
  // With several branches a close belongs to one: the owner looking at "All branches" picks one first.
  const branchId = view.multi ? view.current?.id ?? null : null;
  const needsBranch = view.multi && !branchId;
  const { data: drawer } = useCashDrawer(branchId);
  const { data: closes = [] } = useCashCloses(month);
  const { data: people = [] } = useGymUsers();
  const [closing, setClosing] = useState(false);
  const [open, setOpen] = useState<CashClose | null>(null);
  const shown = closes.filter((c) => view.inView(c));
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? '—';
  const short = shown.filter((c) => c.difference < 0).reduce((s, c) => s - c.difference, 0);
  const over = shown.filter((c) => c.difference > 0).reduce((s, c) => s + c.difference, 0);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('cash.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => {
          await qc.invalidateQueries({ queryKey: ['cashDrawer'] });
          await qc.invalidateQueries({ queryKey: ['cashCloses'] });
          e.detail.complete();
        }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />

        {needsBranch ? (
          <p className="muted pad cash-pick">{t('cash.pickBranch')}</p>
        ) : (
          <div className="card cash-drawer">
            <p className="card-title">{view.multi ? t('cash.drawerAt', { branch: view.nameOf(branchId) }) : t('cash.drawer')}</p>
            {drawer && (
              <p className="muted cash-since">
                {drawer.closedBefore
                  ? t('cash.sinceLast', { when: closeTime(drawer.since, lang, t('common.today')), name: drawer.lastBy ?? '—' })
                  : t('cash.sinceStart')}
              </p>
            )}
            {drawer?.lastNote && (
              <p className="cash-handover" data-testid="cash-handover">
                <strong>{t('cash.noteFrom', { name: drawer.lastBy ?? '—' })}</strong> {drawer.lastNote}
              </p>
            )}
            {isOwner && drawer?.cashIn !== undefined ? (
              <>
                <div className="big-number"><Money text={formatMMK((drawer.opening ?? 0) + drawer.cashIn + (drawer.shopIn ?? 0))} /></div>
                <p className="muted cash-parts">
                  {t('cash.parts', { left: formatMMK(drawer.opening ?? 0), cash: formatMMK(drawer.cashIn), count: drawer.payments ?? 0 })}
                  {(drawer.sales ?? 0) > 0 && ` + ${t('cash.shopPart', { amount: formatMMK(drawer.shopIn ?? 0), count: drawer.sales })}`}
                </p>
              </>
            ) : (
              <p className="cash-blind">{t('cash.blindHint')}</p>
            )}
            <IonButton expand="block" disabled={!online} onClick={() => setClosing(true)}>{t('cash.close')}</IonButton>
            {!online && (
              <p className="muted cash-offline"><IonIcon icon={wifiOff} aria-hidden="true" /> {t('cash.needsInternet')}</p>
            )}
          </div>
        )}

        <div className="month-switch pad">
          <IonButton fill="clear" aria-label={t('report.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
            <IonIcon slot="icon-only" icon={chevronLeft} />
          </IonButton>
          <strong aria-live="polite">{formatMonth(new Date(y, m - 1, 1), lang)}</strong>
          <IonButton fill="clear" aria-label={t('report.nextMonth')} disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
            <IonIcon slot="icon-only" icon={chevronRight} />
          </IonButton>
        </div>
        <h2 className="section-title">{isOwner ? t('cash.closes') : t('cash.myCloses')}</h2>
        {isOwner && shown.length > 0 && (
          <p className="muted pad cash-month">{t('cash.monthSum', { count: shown.length, short: formatMMK(short), over: formatMMK(over) })}</p>
        )}
        {shown.length === 0 ? (
          <div className="empty">{t('cash.none')}</div>
        ) : (
          <IonList inset className="cash-closes">
            {shown.map((c) => (
              <IonItem key={c.id} button detail={false} onClick={() => setOpen(c)}>
                <IonLabel>
                  <h3>{closeTime(c.closedAt, lang, t('common.today'))}</h3>
                  <p>{nameOf(c.closedBy)}{view.multi && !view.current ? ` · ${view.nameOf(c.branchId)}` : ''}</p>
                </IonLabel>
                <IonNote slot="end"><DifferenceBadge difference={c.difference} /></IonNote>
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 24 }} />

        <CloseModal isOpen={closing} branchId={branchId} onClose={() => setClosing(false)} />
        <CloseDetail close={open} who={open ? nameOf(open.closedBy) : ''} where={open && view.multi ? view.nameOf(open.branchId) : ''}
          onClose={() => setOpen(null)} />
      </IonContent>
    </IonPage>
  );
}

/** One close, line by line: from what was left to what stays in the drawer. */
function CloseDetail({ close, who, where, onClose }: { close: CashClose | null; who: string; where: string; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const c = close;
  const line = (label: string, value: string, strong = false) => (
    <div className={strong ? 'strong' : ''}><dt>{label}</dt><dd>{value}</dd></div>
  );
  return (
    <IonModal isOpen={!!c} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('cash.detailTitle')}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {c && (
          <div className="stack">
            <p className="muted" style={{ margin: 0 }}>
              {closeTime(c.closedAt, lang, t('common.today'))} · {who}{where && ` · ${where}`}
            </p>
            <div className="cash-result"><DifferenceBadge difference={c.difference} /></div>
            <dl className="profit-sum cash-lines">
              {line(t('cash.opening'), formatMMK(c.opening))}
              {line(t('cash.cashIn', { count: c.payments }), `+${formatMMK(c.cashIn)}`)}
              {c.sales > 0 && line(t('cash.shopIn', { count: c.sales }), `+${formatMMK(c.shopIn)}`)}
              {c.paidOut > 0 && line(t('cash.paidOut'), `−${formatMMK(c.paidOut)}`)}
              {line(t('cash.expected'), formatMMK(c.expected), true)}
              {line(t('cash.counted'), formatMMK(c.counted), true)}
              {line(t('cash.taken'), formatMMK(c.taken))}
              {line(t('cash.left'), formatMMK(c.counted - c.taken))}
            </dl>
            {c.note && <p className="cash-note">{c.note}</p>}
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}

/** Whole kyat from an input, or 0. */
const kyat = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

/** The count: cash in the drawer (or note by note), what was paid out of it, and what is taken out. */
function CloseModal({ isOpen, branchId, onClose }: { isOpen: boolean; branchId: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [byNotes, setByNotes] = useState(false);
  const [notes, setNotes] = useState<Record<number, number>>({});
  const [counted, setCounted] = useState<number | null>(null);
  const [taken, setTaken] = useState(0);
  const [paidOut, setPaidOut] = useState<PaidOut[]>([]);
  const [note, setNote] = useState('');
  // One id per count, so a double tap or a retry closes once.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const total = byNotes ? notesTotal(notes) : counted ?? 0;
  const ready = byNotes ? total > 0 || Object.keys(notes).length > 0 : counted !== null;
  const badPaidOut = paidOut.some((x) => x.amount < 1);

  const reset = () => {
    setByNotes(false); setNotes({}); setCounted(null); setTaken(0); setPaidOut([]); setNote(''); setRequestId(crypto.randomUUID());
  };
  const setOut = (i: number, patch: Partial<PaidOut>) => setPaidOut((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    const c = await run(() => api.closeCash(gymId!, userId!, { branchId, counted: total, taken, paidOut, note, requestId }), {
      loading: 'toast.saving', success: 'cash.closedToast',
    });
    if (!c) return;
    reset();
    onClose();
    const kind = differenceKind(c.difference);
    void presentAlert({
      header: kind === 'match' ? t('cash.resultMatch') : t(`cash.result_${kind}`, { amount: formatMMK(Math.abs(c.difference)) }),
      message: t('cash.resultText', { counted: formatMMK(c.counted), expected: formatMMK(c.expected), left: formatMMK(c.counted - c.taken) }),
      buttons: [t('common.done')],
    });
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={1} breakpoints={[0, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('cash.close')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy || !ready || taken > total || badPaidOut} onClick={() => void save()}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <p className="muted" style={{ margin: 0 }}>{t('cash.countHint')}</p>
          <IonItem lines="none" className="monthly-toggle">
            <IonToggle checked={byNotes} onIonChange={(e) => setByNotes(e.detail.checked)}>{t('cash.byNotes')}</IonToggle>
          </IonItem>
          {byNotes ? (
            <div className="cash-notes">
              {NOTES.map((n) => (
                <IonInput key={n} label={`${formatMMK(n)} ×`} labelPlacement="start" fill="outline" type="number" inputmode="numeric"
                  value={notes[n] ?? ''} onIonInput={(e) => setNotes((all) => ({ ...all, [n]: kyat(e.detail.value) }))} />
              ))}
              <p className="cash-notes-total"><span>{t('cash.counted')}</span><strong>{formatMMK(total)}</strong></p>
            </div>
          ) : (
            <IonInput label={t('cash.counted')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              value={counted ?? ''} onIonInput={(e) => setCounted(e.detail.value === '' ? null : kyat(e.detail.value))} />
          )}

          <div>
            <p className="card-title">{t('cash.paidOutTitle')}</p>
            <p className="muted" style={{ margin: '0 0 8px' }}>{t('cash.paidOutHint')}</p>
            {paidOut.map((x, i) => (
              <div key={i} className="cash-out">
                <IonSelect interface="action-sheet" label={t('expenses.category')} labelPlacement="stacked" fill="outline" value={x.category}
                  onIonChange={(e) => setOut(i, { category: e.detail.value as ExpenseCategory })}>
                  {EXPENSE_CATEGORIES.map((cat) => <IonSelectOption key={cat} value={cat}>{t(`expenses.cat.${cat}`)}</IonSelectOption>)}
                </IonSelect>
                <IonInput label={t('members.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
                  value={x.amount || ''} onIonInput={(e) => setOut(i, { amount: kyat(e.detail.value) })} />
                <IonInput label={t('expenses.note')} labelPlacement="stacked" fill="outline" maxlength={200}
                  value={x.note} onIonInput={(e) => setOut(i, { note: e.detail.value ?? '' })} />
                <IonButton fill="clear" color="medium" aria-label={t('cash.removePaidOut')}
                  onClick={() => setPaidOut((all) => all.filter((_, j) => j !== i))}>
                  <IonIcon slot="icon-only" icon={trash} />
                </IonButton>
              </div>
            ))}
            {paidOut.length < 10 && (
              <IonButton fill="outline" size="small" onClick={() => setPaidOut((all) => [...all, { category: 'other', amount: 0, note: '' }])}>
                <IonIcon slot="start" icon={add} aria-hidden="true" />{t('cash.addPaidOut')}
              </IonButton>
            )}
          </div>

          <IonInput label={t('cash.taken')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            helperText={t('cash.takenHint')} errorText={t('cash.takenTooMuch')} className={taken > total ? 'ion-invalid ion-touched' : ''}
            value={taken || ''} onIonInput={(e) => setTaken(kyat(e.detail.value))} />
          <div className="card cash-left">
            <div className="muted">{t('cash.left')}</div>
            <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 700 }}>{formatMMK(Math.max(0, total - taken))}</div>
          </div>
          <IonInput label={t('cash.noteNext')} labelPlacement="stacked" fill="outline" maxlength={200}
            helperText={t('cash.noteNextHint')} value={note} onIonInput={(e) => setNote(e.detail.value ?? '')} />
        </div>
      </IonContent>
    </IonModal>
  );
}
