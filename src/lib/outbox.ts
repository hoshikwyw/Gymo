/**
 * The front desk without internet. Check-ins, renewals, training sessions and class marks done while
 * offline are kept on this phone (the "outbox") and sent by themselves when the connection is back.
 *
 * Each saved action has its own id, sent along as the request id: if the phone sends it twice (the
 * answer got lost on a bad line), the server records it once. It also keeps the time it really
 * happened, so the visit or payment lands on the right day. The server takes saved actions up to
 * 3 days old; anything it refuses (already checked in, pack used up) is kept with the reason until the
 * front desk removes it.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../data/api';
import { AppError } from '../data/errors';
import type { PaymentMethod, SaleLine } from '../data/types';
import i18n from '../i18n';
import { useSession } from '../store/session';
import { formatMMK } from './dates';
import { errorMessage, toast, type ActionMessages } from './notify';

export type DeskAction =
  | { kind: 'checkIn'; memberId: string; branchId?: string | null }
  | {
    kind: 'renew'; memberId: string; months: number; amount: number; method: PaymentMethod;
    transactionNo?: string; allowRepeat?: boolean; branchId?: string | null;
    /** The membership type; null/missing: the standard prices. */
    typeId?: string | null;
    /** A lapsed member comes back with the comeback offer. */
    comeback?: boolean;
    /** Paying in parts: left to pay later (`amount` is what was paid now). */
    owed?: number;
    /** A discount, and what it took off the price. */
    discountId?: string | null;
    discountOff?: number;
    /** Only sent when online: a screenshot is too big to keep on the phone, it can be added later. */
    proof?: string;
  }
  | {
    // A payment toward what a renewal (paymentId) left owed.
    kind: 'payOwed'; memberId: string; paymentId: string; amount: number; method: PaymentMethod;
    transactionNo?: string; allowRepeat?: boolean; branchId?: string | null; proof?: string;
  }
  // Renewing a whole family; memberId is the payer. `people` is for the list on the phone.
  | {
    kind: 'renewFamily'; memberId: string; familyId: string; people: number; months: number; amount: number; method: PaymentMethod;
    transactionNo?: string; allowRepeat?: boolean; branchId?: string | null; owed?: number; proof?: string;
  }
  // Renting a locker, or extending the member's own. `number` is for the list on the phone.
  | {
    kind: 'rentLocker'; memberId: string; lockerId: string; number: string; months: number; amount: number; method: PaymentMethod;
    transactionNo?: string; allowRepeat?: boolean;
  }
  | { kind: 'ptSession'; memberId: string; packId: string; coach?: string }
  | { kind: 'attendance'; memberId: string; classId: string; date: string; came: boolean | null }
  // A shop sale belongs to no member: memberId is ''. `total` and `items` are for the list on the phone.
  | { kind: 'sale'; memberId: ''; lines: SaleLine[]; method: PaymentMethod; branchId?: string | null; total: number; items: number }
  // Day passes are for visitors, not members: memberId is ''. `price` is for the list on the phone.
  | { kind: 'sellPass'; memberId: ''; pass: string; name: string; phone: string; method: PaymentMethod; branchId?: string | null; price: number }
  | { kind: 'usePass'; memberId: ''; passId: string; name: string; branchId?: string | null };

export interface OutboxItem {
  /** Also the request id the server sees. */
  id: string;
  /** Who saved it: only they send it, when they are signed in. */
  userId: string;
  action: DeskAction;
  /** When it happened at the desk (ISO). */
  at: string;
  /** Why the server refused it (an i18n key), if it did. */
  failed?: string;
}

interface OutboxState {
  items: OutboxItem[];
  add: (item: OutboxItem) => void;
  remove: (id: string) => void;
  fail: (id: string, reason: string) => void;
}

export const useOutbox = create<OutboxState>()(persist((set) => ({
  items: [],
  add: (item) => set((s) => ({ items: [...s.items, item] })),
  remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
  fail: (id, reason) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, failed: reason } : i)) })),
}), { name: 'gymo-outbox', version: 1 }));

/** This person's saved actions (other people who used this phone keep theirs). */
export const useMyOutbox = () => {
  const userId = useSession((s) => s.userId);
  const items = useOutbox((s) => s.items);
  return items.filter((i) => i.userId === userId);
};

/** Saved actions still waiting to be sent, for one member. */
export const useWaitingFor = (memberId?: string) => useMyOutbox().filter((i) => !i.failed && i.action.memberId === memberId);

/** What a saved action was, in words: "Renewal · 1 month · 50,000 Ks". */
export function actionText(item: OutboxItem) {
  const a = item.action;
  switch (a.kind) {
    case 'checkIn': return i18n.t('offline.kind.checkIn');
    case 'renew': return i18n.t('offline.kind.renew', { months: i18n.t('members.months', { count: a.months }), amount: formatMMK(a.amount) });
    case 'payOwed': return i18n.t('offline.kind.payOwed', { amount: formatMMK(a.amount) });
    case 'renewFamily': return i18n.t('offline.kind.renewFamily', { count: a.people, months: i18n.t('members.months', { count: a.months }), amount: formatMMK(a.amount) });
    case 'rentLocker': return i18n.t('offline.kind.rentLocker', { number: a.number, months: i18n.t('members.months', { count: a.months }), amount: formatMMK(a.amount) });
    case 'ptSession': return i18n.t('offline.kind.ptSession');
    case 'attendance': return i18n.t(a.came === null ? 'offline.kind.unmark' : a.came ? 'offline.kind.came' : 'offline.kind.missed');
    case 'sale': return i18n.t('offline.kind.sale', { count: a.items, amount: formatMMK(a.total) });
    case 'sellPass': return i18n.t('offline.kind.sellPass', { pass: a.pass, name: a.name, amount: formatMMK(a.price) });
    case 'usePass': return i18n.t('offline.kind.usePass', { name: a.name });
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
/** Whether the phone says it has a connection. */
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

const isNetworkError = (e: unknown) => (e instanceof AppError && e.message === 'errors.network') || e instanceof TypeError;

/** Sends one saved action with its id and time. */
function perform(item: OutboxItem): Promise<unknown> {
  const desk = { requestId: item.id, at: item.at };
  const a = item.action;
  switch (a.kind) {
    case 'checkIn': return api.ownerCheckIn(a.memberId, a.branchId, desk);
    case 'renew': return api.renewMembership(a.memberId, { ...a, ...desk });
    case 'payOwed': return api.payOwed(a.paymentId, { ...a, ...desk });
    case 'renewFamily': return api.renewFamily(a.familyId, { ...a, ...desk });
    case 'rentLocker': return api.rentLocker(a.lockerId, a.memberId, { ...a, ...desk }, useSession.getState().userId ?? '');
    case 'ptSession': return api.tickPtSession(a.packId, a.coach, desk);
    case 'attendance': return api.markAttendance(a.classId, a.date, a.memberId, a.came);
    case 'sale': {
      const { gymId, userId } = useSession.getState();
      return api.sell(gymId ?? '', userId ?? '', a.lines, a.method, a.branchId, desk);
    }
    case 'sellPass': {
      const { gymId, userId } = useSession.getState();
      return api.sellDayPass(gymId ?? '', userId ?? '', a, desk);
    }
    case 'usePass': return api.useDayPass(a.passId, useSession.getState().userId ?? '', a.branchId, desk);
  }
}

let flushing: Promise<{ sent: number; failed: number }> | null = null;

/**
 * Sends this person's waiting actions in the order they happened. Stops at the first lost connection.
 * A call made while a send is already going waits for it and gets `joined`: the first caller tells the person.
 */
export function flushOutbox(): Promise<{ sent: number; failed: number; joined?: boolean }> {
  if (flushing) return flushing.then((r) => ({ ...r, joined: true }));
  flushing = (async () => {
    let sent = 0;
    let failed = 0;
    if (!navigator.onLine) return { sent, failed };
    const me = useSession.getState().userId;
    for (const item of useOutbox.getState().items.filter((i) => !i.failed && i.userId === me)) {
      try {
        await perform(item);
        useOutbox.getState().remove(item.id);
        sent++;
      } catch (e) {
        if (isNetworkError(e)) break;
        useOutbox.getState().fail(item.id, e instanceof AppError && i18n.exists(e.message) ? e.message : 'toast.error');
        failed++;
      }
    }
    return { sent, failed };
  })().finally(() => { flushing = null; });
  return flushing;
}

/**
 * For the owner and front desk, once in the app: sends saved actions when the connection comes back,
 * when the app is opened again, and every 20 seconds while some are waiting.
 */
export function useOutboxSync() {
  const qc = useQueryClient();
  const userId = useSession((s) => s.userId);
  const waiting = useOutbox((s) => s.items.some((i) => !i.failed && i.userId === userId));

  useEffect(() => {
    if (!userId) return;
    const send = () => void flushOutbox().then(({ sent, failed, joined }) => {
      if (joined) return;
      if (sent) {
        toast.success(i18n.t('offline.sent', { count: sent }));
        void qc.invalidateQueries();
      }
      if (failed) toast.warning(i18n.t('offline.someFailed', { count: failed }));
    });
    const onVisible = () => document.visibilityState === 'visible' && send();
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', onVisible);
    const timer = waiting ? window.setInterval(send, 20_000) : undefined;
    if (waiting) send();
    return () => {
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [qc, userId, waiting]);
}

/**
 * Runs a front-desk action that can wait for the internet: sent right away when online (with toasts,
 * like useAction), or saved on the phone when offline or when the connection drops on the way.
 * Resolves to the result, 'saved' when it was kept for later, or undefined when the server refused it.
 */
export function useDeskAction() {
  const qc = useQueryClient();
  const add = useOutbox((s) => s.add);
  const userId = useSession((s) => s.userId);
  const [busy, setBusy] = useState(false);

  const send = useCallback(async <T,>(action: DeskAction, msgs: ActionMessages<T>): Promise<T | 'saved' | undefined> => {
    const item: OutboxItem = { id: crypto.randomUUID(), userId: userId ?? '', action, at: new Date().toISOString() };
    if (!navigator.onLine) {
      add(item);
      toast.info(i18n.t('offline.saved'), { duration: 4000 });
      return 'saved';
    }
    setBusy(true);
    const id = toast.loading(i18n.t(msgs.loading ?? 'toast.working'));
    try {
      const result = (await perform(item)) as T;
      const title = typeof msgs.success === 'function' ? msgs.success(result) : i18n.t(msgs.success);
      toast.update(id, { type: 'success', title, duration: 3000 });
      void qc.invalidateQueries();
      return result;
    } catch (e) {
      if (isNetworkError(e)) {
        const a = item.action;
        add(a.kind === 'renew' || a.kind === 'payOwed' || a.kind === 'renewFamily' ? { ...item, action: { ...a, proof: undefined } } : item);
        toast.update(id, { type: 'info', title: i18n.t('offline.saved'), duration: 4000 });
        return 'saved';
      }
      toast.update(id, { type: 'error', title: errorMessage(e), duration: 6000 });
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [add, qc, userId]);

  return { send, busy };
}
