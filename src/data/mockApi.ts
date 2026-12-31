/**
 * Offline demo backend: the whole database lives in localStorage, so the app runs with no
 * server. Used when no Supabase project is configured (see api.ts). supabaseApi.ts implements
 * the same functions against Supabase. Passwords are not checked here.
 */
import { addDays, addMonths, daysLeft, isPaused, todayKey } from '../lib/dates';
import { parseCheckInCode } from '../lib/checkInCode';
import type { ImportMember } from '../lib/memberImport';
import { isMyanmarMobile, phoneKey } from '../lib/phone';
import { cleanTransactionNo, isTransactionNo } from '../lib/transactionNo';
import { MONTH_OPTIONS } from '../lib/subscription';
import { daysInMonth, findOccasions } from '../lib/celebrations';
import { periodStart, type LeaderboardPeriod } from '../lib/leaderboard';
import { LOCKER_MONTHS, liveRentals, nextDay, rentalUntil } from '../lib/lockers';
import { senderOf } from '../lib/notifications';
import { colorsFor, faceValue, isLibraryFace, type AvatarChoice } from '../lib/avatars';
import { AppError } from './errors';
import { createSeed } from './seed';
import type {
  Activity, ActivityKind, LiveCheckIn, SharedAccount, MissingMember, MissingReport, GymPerson, AnnouncementAudience, AppNotification, Role, Announcement, BodyLog, Branch, BranchInput, Badge, BadgeIcon, BusyNow, Challenge, ChallengeInput, ClosureKind, Discount, DiscountInput, DiscountStat, Equipment, GuestPass, Feedback, FeedbackInput, StoredFeedback, Lead, LeadInput, LeadSource, LeadStatus, EquipmentRepair, GymClosure, Family, FamilyPrice, MyFamilyRow, Payment, Locker, LockerRental, Celebration, CelebrationLog, OccasionKind, CheckIn, ClassBooking, ClassInput, ClassReport, CashClose, CashCloseInput, CashDrawer, Product, ProductInput, DayPass, DayPassOption, DayPassReport, SalaryPayment, StaffMonthRow, StaffPay, StaffShift, ComebackOffer, WinbackReport, MembershipType, MembershipTypeInput, TypeReportRow, MyReferrals, ReferralReport, Sale, SaleLine, ShopReport, DeskOptions, Expense, ExpenseInput, ProfitReport, RecurringExpense, RecurringExpenseInput, PtPack, PtPackage, PtPackageInput, PtReport, ClassSpots, Db, GymClass, Exercise, FoodLog, Gym, GymReport, LeaderboardRow, MemberActivity, PaymentMethod, Post, PostKind, ProgressPhoto, User,
  PayTo, PlanId, RenewalRequest, Reminder, ReminderChannel, SubscriptionPayment, SubscriptionPlan, WorkoutPlan,
} from './types';

const KEY = 'gymo-db-v1';

/** Extra demo data another app adds to a fresh demo (the Gymo admin app adds the other gyms). */
const seedExtras: ((db: Db) => void)[] = [];
export const addToDemoSeed = (fn: (db: Db) => void) => seedExtras.push(fn);

/** The gym's branches, first branch first. */
const branchesOf = (db: Db, gymId: string) =>
  (db.branches ?? []).filter((b) => b.gymId === gymId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const firstBranch = (db: Db, gymId: string) => branchesOf(db, gymId)[0]?.id ?? null;

/**
 * Like private.queue_push on the server: saves a message in the inbox of each of these people who uses
 * the app (the demo sends no pushes). The words for each kind are in src/lib/notifications.ts.
 */
function notify(db: Db, people: (string | null | undefined)[], kind: string, data: Record<string, unknown>) {
  const createdAt = new Date().toISOString();
  const users = db.users.filter((u) => people.includes(u.id) && (u.role !== 'member' || u.appLinked));
  db.notifications = [
    ...(db.notifications ?? []),
    ...users.map((u): AppNotification => ({ id: id('nt'), profileId: u.id, kind, data, sender: senderOf(kind), createdAt })),
  ];
}

/** Who is signed in on this phone, like auth.uid() on Supabase. */
function signedIn(db: Db) {
  try {
    const userId = JSON.parse(localStorage.getItem('gymo-session') ?? 'null')?.state?.userId;
    return db.users.find((u) => u.id === userId) ?? null;
  } catch {
    return null;
  }
}

interface LogLine {
  branchId?: string | null;
  memberId?: string | null;
  memberName?: string;
  amount?: number | null;
  detail?: Record<string, unknown>;
  flagged?: boolean;
  at?: string;
}

/**
 * Like private.log_activity() on Supabase: what the owner or front desk signed in did, for "Who did
 * what". Members' own actions are not logged. Only the front desk's are flagged, and a flagged one
 * tells the owner (a short cash count already does by itself).
 */
function logActivity(db: Db, gymId: string, kind: ActivityKind, x: LogLine = {}) {
  const me = signedIn(db);
  if (!me || me.role === 'member' || me.gymId !== gymId) return;
  const flagged = !!x.flagged && me.role === 'staff';
  const detail = Object.fromEntries(Object.entries(x.detail ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 0 && v !== false));
  const now = new Date().toISOString();
  db.activity = [...(db.activity ?? []), {
    id: id('ac'), gymId, branchId: x.branchId ?? null, actorId: me.id, actorName: me.name, actorRole: me.role, kind,
    memberId: x.memberId ?? null, memberName: x.memberName ?? db.users.find((u) => u.id === x.memberId)?.name ?? '',
    amount: x.amount ?? null, detail, flagged, at: x.at ?? now,
  }];
  if (flagged && kind !== 'cashClose') {
    notify(db, db.users.filter((u) => u.gymId === gymId && u.role === 'owner').map((u) => u.id), 'deskCheck',
      { name: me.name, what: kind === 'payment' ? 'lowPrice' : kind, path: '/owner/dashboard/activity' });
  }
}

/** Saves a payment and logs it, like the payments trigger: flagged when it was less than the price after any discount. */
function addPayment(db: Db, p: Payment) {
  db.payments.push(p);
  if (p.paysOff) {
    logActivity(db, p.gymId, 'owedPaid', { branchId: p.branchId, memberId: p.memberId, amount: p.amount, detail: { method: p.method }, at: p.paidAt });
    return;
  }
  const list = p.months ? typePrice(db, p.gymId, p.typeId, p.months) : undefined;
  const low = list !== undefined && !p.familyId && !p.comeback && !p.lockerMonths && !p.ptSessions
    && p.amount + (p.owed ?? 0) < list - (p.discountOff ?? 0);
  logActivity(db, p.gymId, 'payment', {
    branchId: p.branchId, memberId: p.memberId, amount: p.amount, flagged: low, at: p.paidAt,
    detail: {
      months: p.months, method: p.method, owed: p.owed, off: p.discountOff, comeback: p.comeback, family: !!p.familyId,
      lockerMonths: p.lockerMonths, ptSessions: p.ptSessions, price: low ? list : undefined,
    },
  });
}

const BADGE_ICONS: BadgeIcon[] = ['medal', 'trophy', 'flame', 'star', 'bolt'];

/**
 * Like the database's check-in trigger: members who came the challenge's goal in days get its badge
 * and are told. (The demo does it when challenges or badges are read.)
 */
function awardBadges(db: Db, gymId: string) {
  const today = todayKey();
  for (const c of (db.challenges ?? []).filter((x) => x.gymId === gymId && x.starts <= today)) {
    for (const m of db.users.filter((u) => u.gymId === gymId && u.role === 'member')) {
      if ((db.badges ?? []).some((b) => b.challengeId === c.id && b.memberId === m.id)) continue;
      const days = new Set(db.checkIns.filter((x) => x.memberId === m.id && x.gymId === gymId).map((x) => todayKey(new Date(x.at)))
        .filter((d) => d >= c.starts && d <= c.ends));
      if (days.size < c.goal) continue;
      db.badges = [...(db.badges ?? []), { challengeId: c.id, memberId: m.id, earnedAt: new Date().toISOString() }];
      notify(db, [m.id], 'badgeEarned', { title: c.title, goal: c.goal, path: '/member/me' });
    }
  }
}

/** What a discount takes off a price. */
const discountTakesOff = (d: Discount, price: number) => (d.kind === 'percent' ? Math.round((price * d.value) / 100) : Math.min(d.value, price));

/** Times a discount was used: payments, and in-app renewals waiting for the desk. */
const discountUses = (db: Db, discountId: string) =>
  db.payments.filter((p) => p.discountId === discountId).length
  + (db.renewalRequests ?? []).filter((r) => r.discountId === discountId && r.status === 'pending').length;

/** The discount if it can be used in the gym on `day`; else the reason. */
const usableDiscount = (db: Db, discountId: string, gymId: string, day: string) => {
  const d = must((db.discounts ?? []).find((x) => x.id === discountId && x.gymId === gymId), 'errors.discountCode');
  if (day < d.starts || day > d.ends || d.stoppedAt) throw new AppError('errors.discountEnded');
  if (d.maxUses !== null && discountUses(db, d.id) >= d.maxUses) throw new AppError('errors.discountUsedUp');
  return d;
};

/** An in-app renewal's discount: the code's, else the best running one that needs no code. */
const renewalDiscount = (db: Db, gymId: string, price: number, code?: string) => {
  const today = todayKey();
  if (code?.trim()) {
    const found = (db.discounts ?? []).find((d) => d.gymId === gymId && d.code === code.trim().toUpperCase());
    return usableDiscount(db, must(found, 'errors.discountCode').id, gymId, today);
  }
  return (db.discounts ?? []).filter((d) => d.gymId === gymId && !d.code && !d.stoppedAt && d.starts <= today && today <= d.ends
    && (d.maxUses === null || discountUses(db, d.id) < d.maxUses))
    .sort((a, b) => discountTakesOff(b, price) - discountTakesOff(a, price))[0];
};

/** Passes a member used up this month: used ones, and open ones not yet expired. */
const guestPassesTaken = (passes: GuestPass[], memberId: string) => {
  const month = todayKey().slice(0, 7);
  return passes.filter((x) => x.memberId === memberId && todayKey(new Date(x.createdAt)).slice(0, 7) === month
    && (x.usedAt || x.expiresOn >= todayKey())).length;
};

/** Like the database trigger: leads with a new member's phone joined. */
function leadsJoined(db: Db, members: User[]) {
  for (const m of members) {
    if (m.role !== 'member' || !phoneKey(m.phone)) continue;
    for (const l of db.leads ?? []) {
      if (l.gymId === m.gymId && l.status !== 'joined' && samePhone(l.phone, m.phone)) {
        Object.assign(l, { status: 'joined', memberId: m.id, followUp: null, closedAt: new Date().toISOString() });
      }
    }
  }
}

const LEAD_SOURCES: LeadSource[] = ['walkin', 'phone', 'facebook', 'viber', 'friend', 'other'];

/** Each day from one date key to another, both included. */
function eachDay(starts: string, ends: string) {
  const days: string[] = [];
  for (let d = starts; d <= ends; d = todayKey(addDays(new Date(`${d}T12:00:00`), 1))) days.push(d);
  return days;
}

/**
 * Like private.apply_closure: every member whose membership runs into the closure gets the closed
 * days up to their end date that were not inside one of their pauses.
 */
function applyClosure(db: Db, c: GymClosure) {
  if (!c.extend || c.appliedAt) return;
  const days = eachDay(c.starts, c.ends);
  for (const m of db.users) {
    if (m.gymId !== c.gymId || m.role !== 'member' || !m.membershipEnd) continue;
    const endKey = todayKey(new Date(m.membershipEnd));
    if (endKey < c.starts) continue;
    const pauses = (db.pauses ?? []).filter((p) => p.memberId === m.id);
    const count = days.filter((d) => d <= endKey && !pauses.some((p) =>
      p.starts <= d && d <= (p.resumedOn ? todayKey(addDays(new Date(`${p.resumedOn}T12:00:00`), -1)) : p.ends))).length;
    if (count === 0) continue;
    c.extensions.push({ memberId: m.id, days: count });
    m.membershipEnd = addDays(new Date(m.membershipEnd), count).toISOString();
    notify(db, [m.id], 'closureDays', { days: count, date: todayKey(new Date(m.membershipEnd)), path: '/member/me' });
  }
  c.appliedAt = new Date().toISOString();
}

/** Whether a person with this role sees an announcement for this audience (the owner sees all). */
const seesAnnouncement = (audience: AnnouncementAudience | undefined, role: Role | null | undefined) =>
  !audience || audience === 'everyone' || role === 'owner' || (audience === 'staff') === (role === 'staff');

/**
 * Like the database: every gym has a branch, members and staff have a home branch, and every visit
 * and payment has the branch where it happened. Demo data saved before branches gets them here.
 * Returns whether anything changed.
 */
function ensureBranches(db: Db) {
  let changed = false;
  db.branches ??= [];
  for (const g of db.gyms) {
    if (db.branches.some((b) => b.gymId === g.id)) continue;
    db.branches.push({ id: `br_${g.id}`, gymId: g.id, name: g.name, address: g.address, phone: g.phone, createdAt: new Date(0).toISOString() });
    changed = true;
  }
  const home = new Map(db.users.map((u) => [u.id, u.branchId]));
  for (const u of db.users) {
    if (u.role !== 'owner' && !u.branchId) {
      u.branchId = firstBranch(db, u.gymId);
      home.set(u.id, u.branchId);
      changed = true;
    }
  }
  for (const x of [...db.payments, ...db.checkIns]) {
    if (x.branchId) continue;
    x.branchId = (x.memberId && home.get(x.memberId)) || firstBranch(db, x.gymId);
    changed = true;
  }
  // Check-in codes used to be one per gym, by gym id: it becomes the first branch's.
  for (const g of db.gyms) {
    const old = db.checkInCodes?.[g.id];
    if (!old) continue;
    const b = firstBranch(db, g.id)!;
    db.checkInCodes![b] ??= old;
    delete db.checkInCodes![g.id];
    changed = true;
  }
  return changed;
}

const load = (): Db => {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const db = JSON.parse(raw) as Db;
    if (ensureBranches(db)) localStorage.setItem(KEY, JSON.stringify(db));
    return db;
  }
  const seed = createSeed();
  seedExtras.forEach((fn) => fn(seed));
  ensureBranches(seed);
  localStorage.setItem(KEY, JSON.stringify(seed));
  return seed;
};

const save = (db: Db) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new AppError('errors.storageFull');
  }
};

const id = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));

/** Read-only access with simulated network latency. */
async function read<T>(fn: (db: Db) => T): Promise<T> {
  await wait(150);
  return structuredClone(fn(load()));
}

/** Read-modify-write with simulated network latency. Deletes return the deleted id, so callers can tell success from failure. */
async function write<T>(fn: (db: Db) => T): Promise<T> {
  await wait();
  const db = load();
  const result = fn(db);
  save(db);
  return structuredClone(result);
}

const must = <T>(v: T | undefined, key = 'errors.notFound'): T => {
  if (v === undefined) throw new AppError(key);
  return v;
};

/** The demo database, for the Gymo admin app's own demo calls. */
export const demoDb = { read, write, must, notify };

const samePhone = (a: string, b: string) => phoneKey(a) !== '' && phoneKey(a) === phoneKey(b);

const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

const newCheckInCode = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

/** A branch's check-in code, created on first use (new branches, and demo data saved before QR check-in). */
const checkInCodeOf = (db: Db, branchId: string) => {
  db.checkInCodes ??= {};
  db.checkInCodes[branchId] ??= newCheckInCode();
  return db.checkInCodes[branchId];
};

/** The desk screen's code changes every 30 seconds; this is the number of the 30 seconds we are in. */
const LIVE_SECONDS = 30;
const liveWindow = () => Math.floor(Date.now() / 1000 / LIVE_SECONDS);

/** The changing code for one 30 seconds, made from the printed code (the server keeps a separate secret). */
const liveCodeOf = (db: Db, branchId: string, w: number) => {
  const seed = `${checkInCodeOf(db, branchId)}:${w}`;
  let h = 0x811c9dc5;
  let out = '';
  for (let i = 0; i < 8; i++) {
    for (const ch of `${seed}:${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    out += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[h % 32];
  }
  return out;
};

/** Like private.branch_for_code(): the branch a scanned or typed code is for. */
const branchForCode = (db: Db, gymId: string, text: string) => {
  const code = parseCheckInCode(text);
  const w = liveWindow();
  let old = false;
  for (const b of branchesOf(db, gymId)) {
    if (code && (code === liveCodeOf(db, b.id, w) || code === liveCodeOf(db, b.id, w - 1))) return b;
    if (code && code === checkInCodeOf(db, b.id)) {
      if (!db.checkInLiveOnly?.[b.id]) return b;
      old = true;
    } else if (code && Array.from({ length: 19 }, (_, i) => w - 2 - i).some((x) => liveCodeOf(db, b.id, x) === code)) {
      old = true;
    }
  }
  throw new AppError(old ? 'errors.qrChanged' : 'errors.wrongCheckInCode');
};

/** The branch given, if it is the gym's; else the fallback; else the gym's first branch. */
const branchFor = (db: Db, gymId: string, wanted?: string | null, fallback?: string | null) => {
  if (wanted && !branchesOf(db, gymId).some((b) => b.id === wanted)) throw new AppError('errors.notAllowed');
  return wanted || fallback || firstBranch(db, gymId);
};

/** Refuses members who are not paid up or are paused. A membership lasts through its last day. */
const mustBePaidUp = (member: User) => {
  if (daysLeft(member.membershipEnd) < 0) throw new AppError('errors.expired');
  if (isPaused(member.pausedUntil)) throw new AppError('errors.paused');
};

// ---------- Class booking, like supabase/migrations/20270109000000_class_booking.sql ----------
/** 1 = Monday … 7 = Sunday, for a "YYYY-MM-DD" day. */
const weekdayOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1;
};
/** When a session starts, in the phone's time zone. */
const sessionStart = (c: GymClass, day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = c.startsAt.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
};
const classStarted = (c: GymClass, day: string) => sessionStart(c, day) <= new Date();
const MINUTE = 60_000;
const sessionOf = (db: Db, classId: string, day: string) =>
  (db.classBookings ?? []).filter((b) => b.classId === classId && b.date === day);
/** People waiting move into free spots, first come first served. */
const fillSpots = (db: Db, c: GymClass, day: string) => {
  if (!c.spots || classStarted(c, day)) return;
  const session = sessionOf(db, c.id, day);
  let free = c.spots - session.filter((b) => !b.waiting).length;
  for (const b of session.filter((x) => x.waiting).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (free-- <= 0) break;
    b.waiting = false;
  }
};
/** The bookable session of a class on a day: within the next 7 days, on its weekday, not started. */
const bookableClass = (db: Db, classId: string, day: string) => {
  const c = must(db.classes?.find((x) => x.id === classId));
  if (!c.spots) throw new AppError('errors.noBooking');
  const today = todayKey();
  if (day < today || day > todayKey(addDays(new Date(), 6)) || weekdayOf(day) !== c.weekday) throw new AppError('errors.invalidInput');
  if (classStarted(c, day)) throw new AppError('errors.classStarted');
  return c;
};

/** When a front-desk action happened: now, or a time saved offline in the last 3 days (like desk_time() on Supabase). */
const deskTime = (at?: string) => {
  if (!at) return new Date();
  const t = new Date(at);
  if (Number.isNaN(t.getTime()) || t.getTime() > Date.now() + 10 * 60_000) throw new AppError('errors.invalidInput');
  if (t.getTime() < Date.now() - 3 * 86_400_000) throw new AppError('errors.offlineTooOld');
  return t.getTime() > Date.now() ? new Date() : t;
};

/** Paid-up members only, once a day (the day it happened). Counts at the branch given, or the member's home branch. */
const recordCheckIn = (db: Db, member: User, branchId?: string | null, desk: DeskOptions = {}): CheckIn => {
  const had = desk.requestId && db.checkIns.find((c) => c.requestId === desk.requestId);
  if (had) return had;
  const when = deskTime(desk.at);
  mustBePaidUp(member);
  const today = todayKey(when);
  if (db.checkIns.some((c) => c.memberId === member.id && todayKey(new Date(c.at)) === today)) {
    throw new AppError('errors.alreadyCheckedIn');
  }
  const ci: CheckIn = {
    id: id('ci'), gymId: member.gymId, memberId: member.id, at: when.toISOString(),
    branchId: branchFor(db, member.gymId, branchId, member.branchId), requestId: desk.requestId,
  };
  db.checkIns.push(ci);
  // Checking in from 90 minutes before a booked class until it ends counts as coming to it.
  const now = when.getTime();
  for (const b of db.classBookings ?? []) {
    const c = db.classes?.find((x) => x.id === b.classId);
    if (!c || b.memberId !== member.id || b.waiting || b.date !== today || b.attended != null) continue;
    const start = sessionStart(c, b.date).getTime();
    if (now >= start - 90 * MINUTE && now <= start + c.minutes * MINUTE) b.attended = true;
  }
  return ci;
};

const EXPENSE_CATEGORIES = ['rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'stock', 'other'];
/** Same checks as the expenses tables. */
function cleanExpense<T extends { branchId: string | null; category: string; amount: number; note: string }>(db: Db, gymId: string, input: T): T {
  if (!EXPENSE_CATEGORIES.includes(input.category) || !Number.isInteger(input.amount) || input.amount < 1 || input.amount > 1_000_000_000
    || input.note.length > 200) throw new AppError('errors.invalidInput');
  if (input.branchId && !db.branches?.some((b) => b.id === input.branchId && b.gymId === gymId)) throw new AppError('errors.invalidInput');
  return { ...input, note: input.note.trim() };
}
/** Like the database's daily run: this month's expense for each monthly cost whose day has come. */
/** Where the next close at a branch starts, like private.cash_since() on Supabase. */
function cashSince(db: Db, branchId: string) {
  const closes = (db.cashCloses ?? []).filter((c) => c.branchId === branchId).sort((a, b) => a.closedAt.localeCompare(b.closedAt));
  const last = closes.at(-1);
  const startOfDay = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const floorAt = closes[0]?.openedAt ?? startOfDay;
  const open = db.payments.filter((p) => p.branchId === branchId && p.method === 'cash' && !p.cashCloseId && p.paidAt >= floorAt);
  const openSales = (db.sales ?? []).filter((x) => x.branchId === branchId && x.method === 'cash' && !x.cashCloseId && x.soldAt >= floorAt);
  return {
    openedAt: last?.closedAt ?? startOfDay,
    opening: last ? last.counted - last.taken : 0,
    lastBy: last?.closedBy ? db.users.find((u) => u.id === last.closedBy)?.name ?? null : null,
    open,
    openSales,
  };
}

function addDueExpenses(db: Db, gymId: string) {
  const today = todayKey();
  const month = `${today.slice(0, 7)}-01`;
  for (const r of (db.recurringExpenses ?? []).filter((x) => x.gymId === gymId)) {
    if ((r.lastMonth && r.lastMonth >= month) || Number(today.slice(8)) < r.day) continue;
    db.expenses = [...(db.expenses ?? []), {
      id: id('ex'), gymId, branchId: r.branchId, category: r.category, amount: r.amount, note: r.note,
      spentOn: `${today.slice(0, 7)}-${String(r.day).padStart(2, '0')}`, recurringId: r.id, createdAt: new Date().toISOString(),
    }];
    r.lastMonth = month;
  }
}

export interface JoinInput {
  code: string; name: string; phone: string; password: string;
  /** A friend's invite code from their link; an unknown one is ignored. */
  ref?: string | null;
}

/** Checks a type's name and prices like the database does. */
function cleanType(db: Db, gymId: string, input: MembershipTypeInput, exceptId?: string) {
  const name = input.name.trim();
  const note = input.note.trim();
  const months = input.prices.map((p) => p.months);
  if (!name || name.length > 40 || note.length > 120 || input.prices.length < 1 || input.prices.length > 12
    || new Set(months).size !== months.length
    || input.prices.some((p) => !Number.isInteger(p.months) || p.months < 1 || p.months > 36
      || !Number.isInteger(p.price) || p.price < 0 || p.price > 100_000_000)) throw new AppError('errors.invalidInput');
  if ((db.membershipTypes ?? []).some((k) => k.gymId === gymId && k.active && k.id !== exceptId
    && k.name.trim().toLowerCase() === name.toLowerCase())) throw new AppError('errors.typeNameTaken');
  return { name, note: note || null, prices: [...input.prices].sort((a, b) => a.months - b.months) };
}

/** The price of `months` in a type (null: the gym's standard prices); undefined when not sold. */
const typePrice = (db: Db, gymId: string, typeId: string | null | undefined, months: number) => {
  const prices = typeId
    ? db.membershipTypes?.find((k) => k.id === typeId && k.gymId === gymId && k.active)?.prices
    : db.gyms.find((g) => g.id === gymId)?.pricing;
  return prices?.find((p) => p.months === months)?.price;
};

/** Gives a member their invite code if they have none yet (demo data saved before referrals). */
const referralCodeOf = (db: Db, user: User) => {
  if (!user.referralCode) {
    let c = newCode();
    while (db.users.some((u) => u.referralCode === c)) c = newCode();
    user.referralCode = c;
  }
  return user.referralCode;
};

/** Like private.grant_referral: the member who brought `friend` gets the gym's free days, once. */
function grantReferral(db: Db, friend: User, paymentId: string) {
  const rewards = (db.referralRewards ??= []);
  if (!friend.referredBy || rewards.some((r) => r.friendId === friend.id)) return;
  const days = db.gyms.find((g) => g.id === friend.gymId)?.referralDays ?? 0;
  const by = db.users.find((u) => u.id === friend.referredBy && u.gymId === friend.gymId && u.role === 'member');
  if (!days || !by) return;
  rewards.push({ id: id('rr'), gymId: friend.gymId, referrerId: by.id, friendId: friend.id, days, paymentId, createdAt: new Date().toISOString() });
  const end = by.membershipEnd && new Date(by.membershipEnd) > new Date() ? new Date(by.membershipEnd) : new Date();
  by.membershipEnd = addDays(end, days).toISOString();
}

const membershipPayments = (db: Db, memberId: string) =>
  db.payments.filter((p) => p.memberId === memberId && p.months != null).sort((a, b) => a.paidAt.localeCompare(b.paidAt));

/** After a membership payment: the first one rewards whoever brought the member. */
/** What is still owed on a renewal: its owed amount less the payments toward it. */
function owedLeft(db: Db, paymentId: string) {
  const r = db.payments.find((p) => p.id === paymentId);
  if (!r) return 0;
  return Math.max(0, (r.owed ?? 0) - db.payments.filter((p) => p.paysOff === r.id).reduce((s, p) => s + p.amount, 0));
}

function afterMembershipPayment(db: Db, member: User) {
  const paid = membershipPayments(db, member.id);
  if (paid.length === 1) grantReferral(db, member, paid[0].id);
}
export interface CreateGymInput { gymName: string; name: string; phone: string; password: string }
/** Tables whose changes other people need to see right away. */
export type LiveTable = 'posts' | 'comments' | 'post_likes' | 'announcements' | 'check_ins' | 'notifications';

/** Tidies a transaction number, and refuses one the gym already used for the same wallet, like the database. */
function checkTransactionNo(db: Db, gymId: string, method: PaymentMethod, raw?: string | null, allowRepeat = false, exceptId?: string) {
  const no = cleanTransactionNo(raw ?? '');
  if (!no) return undefined;
  if (!isTransactionNo(no)) throw new AppError('errors.transactionNo');
  if (!allowRepeat && db.payments.some((p) => p.gymId === gymId && p.method === method && p.transactionNo === no && p.id !== exceptId)) {
    throw new AppError('errors.transactionUsed');
  }
  return no;
}

/** Must match the subscription_plans table. */
export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  { id: 'starter', price: 30000, memberLimit: 100 },
  { id: 'growth', price: 60000, memberLimit: 300 },
  { id: 'multi', price: 120000, memberLimit: null },
];

export const mockApi = {
  // ---------- Auth ----------
  /** All demo people, for the one-tap demo logins on the welcome screen. */
  demoUsers: () => read((db) => db.users),

  login: (phone: string, _password: string) =>
    read((db) => {
      // A member who deleted their account keeps the gym's record, but can no longer log in.
      const user = db.users.find((u) => samePhone(u.phone, phone) && !u.accountDeleted);
      if (!user) throw new AppError('errors.wrongLogin');
      return user;
    }),

  /** Checks the code before an account is created; returns the gym's name. */
  gymByCode: (code: string) =>
    read((db) => {
      const gym = db.gyms.find((g) => g.joinCode === code.trim().toUpperCase());
      if (!gym) throw new AppError('errors.invalidCode');
      return gym.name;
    }),

  joinGym: (input: JoinInput) =>
    write((db) => {
      const gym = db.gyms.find((g) => g.joinCode === input.code.trim().toUpperCase());
      if (!gym) throw new AppError('errors.invalidCode');
      // The owner may have added this phone as a member or as front-desk staff.
      const added = db.users.find((u) => u.gymId === gym.id && u.role !== 'owner' && samePhone(u.phone, input.phone));
      const ref = input.ref?.trim().toUpperCase();
      const broughtBy = ref ? db.users.find((u) => u.gymId === gym.id && u.role === 'member' && u.referralCode === ref) : undefined;
      if (added) {
        delete added.accountDeleted;
        added.appLinked = true;
        // Someone the front desk added: remember the friend only if nobody was set and nothing was paid yet.
        if (broughtBy && broughtBy.id !== added.id && added.role === 'member' && !added.referredBy
          && membershipPayments(db, added.id).length === 0) added.referredBy = broughtBy.id;
        return added;
      }
      const user: User = {
        id: id('u'), gymId: gym.id, role: 'member', name: input.name.trim(), phone: input.phone.trim(),
        createdAt: new Date().toISOString(), membershipEnd: null, planId: null, planDay: 0, appLinked: true,
        referredBy: broughtBy?.id ?? null,
      };
      referralCodeOf(db, user);
      db.users.push(user);
      leadsJoined(db, [user]);
      return user;
    }),

  createGym: (input: CreateGymInput) =>
    write((db) => {
      if (db.users.some((u) => samePhone(u.phone, input.phone))) throw new AppError('errors.alreadyInGym');
      const gym: Gym = {
        id: id('gym'), name: input.gymName.trim(), joinCode: newCode(), phone: input.phone.trim(), address: '',
        pricing: [{ months: 1, price: 50000 }, { months: 3, price: 135000 }, { months: 6, price: 250000 }, { months: 12, price: 450000 }],
        plan: 'starter', onTrial: true, paidUntil: addDays(new Date(), 30).toISOString(),
      };
      const owner: User = {
        id: id('u'), gymId: gym.id, role: 'owner', name: input.name.trim(), phone: input.phone.trim(),
        createdAt: new Date().toISOString(),
      };
      db.gyms.push(gym);
      db.users.push(owner);
      ensureBranches(db);
      return owner;
    }),

  logout: async () => {},

  /** The signed-in person, or null when signed out. The demo keeps no server session. */
  restore: async (): Promise<User | null | undefined> => undefined,

  /** Calls back when the server session ends (for example an expired login). */
  onSignedOut: (_cb: () => void) => () => {},

  /**
   * Calls back when someone changes shared data in the gym, so screens can refresh.
   * The demo has no other users, so nothing ever changes. Returns an unsubscribe function.
   */
  subscribe: (_gymId: string, _onChange: (table: LiveTable) => void) => () => {},

  getUser: (userId: string) => read((db) => must(db.users.find((u) => u.id === userId))),

  resetDemo: async () => {
    await wait();
    localStorage.setItem(KEY, JSON.stringify(createSeed()));
  },

  // ---------- Gym ----------
  // Demo data saved before subscriptions has no plan yet: it gets a trial.
  getGym: (gymId: string) =>
    read((db): Gym => {
      const g = must(db.gyms.find((x) => x.id === gymId));
      return { ...g, plan: g.plan ?? 'starter', onTrial: g.onTrial ?? true, paidUntil: g.paidUntil ?? addDays(new Date(), 23).toISOString() };
    }),

  // ---------- Gymo subscription ----------
  listSubscriptionPlans: (): Promise<SubscriptionPlan[]> => Promise.resolve(SUBSCRIPTION_PLANS),

  /** Empty until the demo's Gymo admin adds an account: the demo never shows a real-looking number to pay to. */
  listPayTo: () => read((db): PayTo[] => db.payTo ?? []),

  listSubscriptionPayments: (gymId: string) =>
    read((db) => (db.subscriptionPayments ?? []).filter((p) => p.gymId === gymId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  /** The owner sends a payment with its screenshot (a data: URL). Gymo confirms it later. */
  requestSubscriptionPayment: (gymId: string, input: { plan: PlanId; months: number; method: PaymentMethod; proof?: string; transactionNo?: string }) =>
    write((db) => {
      const plan = SUBSCRIPTION_PLANS.find((p) => p.id === input.plan);
      if (!plan || !(MONTH_OPTIONS as readonly number[]).includes(input.months) || input.method === 'cash') throw new AppError('errors.invalidInput');
      if (!input.proof) throw new AppError('errors.proofRequired');
      const list = (db.subscriptionPayments ??= []);
      if (list.some((p) => p.gymId === gymId && p.status === 'pending')) throw new AppError('errors.paymentPending');
      const no = cleanTransactionNo(input.transactionNo ?? '');
      if (no && !isTransactionNo(no)) throw new AppError('errors.transactionNo');
      const pay: SubscriptionPayment = {
        id: id('sp'), gymId, plan: input.plan, months: input.months, amount: plan.price * input.months, method: input.method,
        transactionNo: no || undefined, proof: input.proof, status: 'pending', createdAt: new Date().toISOString(),
      };
      list.push(pay);
      return pay;
    }),

  cancelSubscriptionPayment: (paymentId: string) =>
    write((db) => {
      const pay = must((db.subscriptionPayments ?? []).find((p) => p.id === paymentId && p.status === 'pending'));
      pay.status = 'cancelled';
      pay.decidedAt = new Date().toISOString();
      return paymentId;
    }),

  // ---------- Push notifications ----------
  // Only the phone apps register; the demo has nowhere to send notifications.
  registerPushDevice: async (_token: string, _platform: 'android' | 'ios', _lang: 'en' | 'my') => {},
  unregisterPushDevice: async (_token: string) => {},

  // ---------- Support, and deleting accounts ----------
  /** Gymo's support phone; empty in the demo until its admin sets one. */
  supportPhone: () => read((db): string | null => db.supportPhone ?? null),

  /**
   * A member or staff member deletes their own account. Like the database: a member's own logs,
   * photos and posts go and the gym keeps its record of them; a staff member's record goes too.
   */
  deleteMyAccount: (userId: string) =>
    write((db) => {
      const me = must(db.users.find((u) => u.id === userId));
      if (me.role === 'owner') throw new AppError('errors.ownerDeletesGym');
      if (me.role === 'staff') {
        db.users = db.users.filter((u) => u.id !== me.id);
        db.reminders?.forEach((r) => { if (r.sentBy === me.id) r.sentBy = null; });
        return;
      }
      const mine = (x: { memberId: string }) => x.memberId !== me.id;
      db.posts = db.posts.filter((p) => p.authorId !== me.id);
      db.posts.forEach((p) => {
        p.comments = p.comments.filter((c) => c.authorId !== me.id);
        p.likes = p.likes.filter((l) => l !== me.id);
      });
      db.bodyLogs = db.bodyLogs.filter(mine);
      db.foodLogs = db.foodLogs.filter(mine);
      db.workoutLogs = db.workoutLogs.filter(mine);
      db.progressPhotos = db.progressPhotos?.filter(mine);
      delete me.goal;
      delete me.goalWeightKg;
      delete me.heightCm;
      delete me.mustChangePassword;
      me.appLinked = false;
      me.accountDeleted = true;
    }),

  /** The owner deletes the gym with everything in it. Payments to Gymo stay, as Gymo's records. */
  deleteMyGym: (userId: string, confirmName: string) =>
    write((db) => {
      const me = must(db.users.find((u) => u.id === userId && u.role === 'owner'));
      const gym = must(db.gyms.find((g) => g.id === me.gymId));
      if (confirmName.trim() !== gym.name.trim()) throw new AppError('errors.gymNameMismatch');
      const other = <T extends { gymId: string }>(x: T) => x.gymId !== gym.id;
      const people = new Set(db.users.filter((u) => u.gymId === gym.id).map((u) => u.id));
      db.gyms = db.gyms.filter((g) => g.id !== gym.id);
      db.users = db.users.filter(other);
      db.payments = db.payments.filter(other);
      db.exercises = db.exercises.filter(other);
      db.plans = db.plans.filter(other);
      db.posts = db.posts.filter(other);
      db.announcements = db.announcements.filter(other);
      db.checkIns = db.checkIns.filter(other);
      db.classes = db.classes?.filter(other);
      db.classBookings = db.classBookings?.filter(other);
      db.gymPayTo = db.gymPayTo?.filter(other);
      db.renewalRequests = db.renewalRequests?.filter(other);
      const theirs = (x: { memberId: string }) => !people.has(x.memberId);
      db.pauses = db.pauses?.filter(theirs);
      db.reminders = db.reminders?.filter(theirs);
      db.workoutLogs = db.workoutLogs.filter(theirs);
      db.bodyLogs = db.bodyLogs.filter(theirs);
      db.foodLogs = db.foodLogs.filter(theirs);
      db.progressPhotos = db.progressPhotos?.filter(theirs);
      for (const b of branchesOf(db, gym.id)) delete db.checkInCodes?.[b.id];
      db.branches = db.branches?.filter(other);
      db.subscriptionPayments?.forEach((p) => {
        if (p.gymId !== gym.id) return;
        p.gymName = gym.name;
        if (p.status === 'pending') {
          p.status = 'cancelled';
          p.decidedAt = new Date().toISOString();
        }
      });
    }),

  updateGym: (gymId: string, patch: Partial<Omit<Gym, 'id'>>) =>
    write((db) => Object.assign(must(db.gyms.find((g) => g.id === gymId)), patch)),

  // ---------- Timetable ----------
  listClasses: (gymId: string) =>
    read((db) => (db.classes ?? []).filter((c) => c.gymId === gymId)
      .sort((a, b) => a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt))),

  /** The same class on each of the given weekdays. */
  addClasses: (gymId: string, input: ClassInput, weekdays: number[]) =>
    write((db) => {
      const added = weekdays.map((weekday): GymClass => ({
        ...input, name: input.name.trim(), coach: input.coach.trim(), weekday, id: id('cl'), gymId,
      }));
      db.classes = [...(db.classes ?? []), ...added];
      return added;
    }),

  /**
   * More spots: people waiting move in. A new weekday or no more booking: upcoming bookings are
   * dropped. Fewer spots: everyone booked keeps their spot.
   */
  updateClass: (classId: string, input: ClassInput) =>
    write((db) => {
      const c = must(db.classes?.find((x) => x.id === classId));
      const before = { weekday: c.weekday, spots: c.spots ?? null };
      Object.assign(c, input, { name: input.name.trim(), coach: input.coach.trim(), spots: input.spots || null });
      const today = todayKey();
      const upcoming = (b: ClassBooking) => b.classId === classId && b.date >= today;
      if (c.weekday !== before.weekday || !c.spots) {
        db.classBookings = db.classBookings?.filter((b) => !upcoming(b));
      } else if (c.spots > (before.spots ?? 0)) {
        new Set((db.classBookings ?? []).filter(upcoming).map((b) => b.date)).forEach((day) => fillSpots(db, c, day));
      }
      return c;
    }),

  deleteClass: (classId: string) =>
    write((db) => {
      must(db.classes?.find((c) => c.id === classId));
      db.classes = db.classes!.filter((c) => c.id !== classId);
      db.classBookings = db.classBookings?.filter((b) => b.classId !== classId);
      return classId;
    }),

  // ---------- Class booking ----------
  /** How full each bookable session of the next 7 days is, and `memberId`'s own booking. */
  listClassSpots: (gymId: string, memberId?: string) =>
    read((db): ClassSpots[] => {
      const out: ClassSpots[] = [];
      for (let n = 0; n < 7; n++) {
        const day = todayKey(addDays(new Date(), n));
        for (const c of (db.classes ?? []).filter((x) => x.gymId === gymId && x.spots && x.weekday === weekdayOf(day))) {
          const session = sessionOf(db, c.id, day);
          const waiting = session.filter((b) => b.waiting).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          const mine = session.find((b) => b.memberId === memberId);
          out.push({
            classId: c.id, date: day, booked: session.length - waiting.length, waiting: waiting.length,
            mine: mine ? (mine.waiting ? 'waiting' : 'booked') : null,
            place: mine?.waiting ? waiting.indexOf(mine) + 1 : null,
          });
        }
      }
      return out;
    }),

  /** Who booked one session (the owner and front desk). */
  listClassBookings: (classId: string, day: string) =>
    read((db) => sessionOf(db, classId, day).sort((a, b) => Number(a.waiting) - Number(b.waiting) || a.createdAt.localeCompare(b.createdAt))),

  /** Books a spot, or a place on the waiting list when the class is full. Booking twice is harmless. */
  bookClass: (memberId: string, classId: string, day: string) =>
    write((db): ClassBooking => {
      const c = bookableClass(db, classId, day);
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member' && u.gymId === c.gymId));
      mustBePaidUp(member);
      if (todayKey(new Date(member.membershipEnd!)) < day) throw new AppError('errors.endsBeforeClass');
      const session = sessionOf(db, classId, day);
      const had = session.find((b) => b.memberId === memberId);
      if (had) return had;
      const booking: ClassBooking = {
        id: id('bk'), gymId: c.gymId, classId, date: day, memberId,
        waiting: session.filter((b) => !b.waiting).length >= c.spots!, createdAt: new Date().toISOString(),
      };
      db.classBookings = [...(db.classBookings ?? []), booking];
      return booking;
    }),

  /** Gives up a spot before the class starts; the first person waiting gets it. */
  cancelBooking: (memberId: string, classId: string, day: string) =>
    write((db) => {
      const c = must(db.classes?.find((x) => x.id === classId));
      if (classStarted(c, day)) throw new AppError('errors.classStarted');
      const booking = must(sessionOf(db, classId, day).find((b) => b.memberId === memberId));
      db.classBookings = db.classBookings!.filter((b) => b !== booking);
      fillSpots(db, c, day);
      return booking.id;
    }),

  /** The front desk marks a booked member as came, missed or (null) not marked, from half an hour before the class until 6 days after. */
  markAttendance: (classId: string, day: string, memberId: string, came: boolean | null) =>
    write((db): ClassBooking => {
      const c = must(db.classes?.find((x) => x.id === classId));
      if (day > todayKey() || day < todayKey(addDays(new Date(), -6))) throw new AppError('errors.invalidInput');
      if (sessionStart(c, day).getTime() - 30 * MINUTE > Date.now()) throw new AppError('errors.classNotStarted');
      const booking = must(sessionOf(db, classId, day).find((b) => b.memberId === memberId && !b.waiting));
      booking.attended = came;
      return booking;
    }),

  /** One member's booked classes of the last 30 days, newest first. */
  listMemberBookings: (memberId: string) =>
    read((db) => {
      const from = todayKey(addDays(new Date(), -30));
      const today = todayKey();
      return (db.classBookings ?? [])
        .filter((b) => b.memberId === memberId && !b.waiting && b.date >= from && b.date <= today)
        .sort((a, b) => b.date.localeCompare(a.date));
    }),

  /** The owner's class numbers for a month (yyyy-mm), up to today, like class_report() on Supabase. */
  classReport: (gymId: string, month: string) =>
    read((db): ClassReport => {
      const today = todayKey();
      const booked = (db.classBookings ?? []).filter((b) => b.gymId === gymId && !b.waiting && b.date.startsWith(month) && b.date <= today);
      const classes = new Map<string, ClassReport['classes'][number] & { keys: Set<string> }>();
      const people = new Map<string, ClassReport['missers'][number]>();
      for (const b of booked) {
        const name = db.classes?.find((c) => c.id === b.classId)?.name ?? '';
        const row = classes.get(name) ?? { name, sessions: 0, booked: 0, came: 0, missed: 0, unmarked: 0, keys: new Set<string>() };
        row.keys.add(`${b.classId} ${b.date}`);
        row.booked++;
        if (b.attended === true) row.came++;
        else if (b.attended === false) row.missed++;
        else row.unmarked++;
        classes.set(name, row);
        const who = people.get(b.memberId) ?? { memberId: b.memberId, name: db.users.find((u) => u.id === b.memberId)?.name ?? '', missed: 0, booked: 0 };
        who.booked++;
        if (b.attended === false) who.missed++;
        people.set(b.memberId, who);
      }
      return {
        classes: [...classes.values()].map(({ keys, ...r }) => ({ ...r, sessions: keys.size }))
          .sort((a, b) => b.booked - a.booked || a.name.localeCompare(b.name)),
        missers: [...people.values()].filter((p) => p.missed >= 2).sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name)),
      };
    }),

  // ---------- Expenses (owner) ----------
  /** A month's expenses (yyyy-mm), newest first. */
  listExpenses: (gymId: string, month: string) =>
    write((db) => {
      addDueExpenses(db, gymId);
      return (db.expenses ?? []).filter((e) => e.gymId === gymId && e.spentOn.startsWith(month))
        .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt));
    }),

  addExpense: (gymId: string, input: ExpenseInput) =>
    write((db): Expense => {
      const e: Expense = { ...cleanExpense(db, gymId, input), id: id('ex'), gymId, recurringId: null, createdAt: new Date().toISOString() };
      db.expenses = [...(db.expenses ?? []), e];
      logActivity(db, gymId, 'expenseAdded', { branchId: e.branchId, amount: e.amount, detail: { category: e.category, note: e.note, day: e.spentOn } });
      return e;
    }),

  updateExpense: (expenseId: string, input: ExpenseInput) =>
    write((db): Expense => {
      const e = must(db.expenses?.find((x) => x.id === expenseId));
      const old = { ...e };
      Object.assign(e, cleanExpense(db, e.gymId, input));
      if (old.amount !== e.amount || old.category !== e.category || old.spentOn !== e.spentOn) {
        logActivity(db, e.gymId, 'expenseChanged', {
          branchId: e.branchId, amount: e.amount, flagged: true,
          detail: {
            category: e.category, note: e.note, day: e.spentOn, oldAmount: old.amount !== e.amount ? old.amount : undefined,
            oldCategory: old.category !== e.category ? old.category : undefined, oldDay: old.spentOn !== e.spentOn ? old.spentOn : undefined,
          },
        });
      }
      return e;
    }),

  deleteExpense: (expenseId: string) =>
    write((db) => {
      const e = must(db.expenses?.find((x) => x.id === expenseId));
      db.expenses = db.expenses!.filter((x) => x.id !== expenseId);
      logActivity(db, e.gymId, 'expenseDeleted', { branchId: e.branchId, amount: e.amount, flagged: true, detail: { category: e.category, note: e.note, day: e.spentOn } });
      // Deleting a salary's expense takes the payment back, like the database.
      db.salaryPayments = db.salaryPayments?.filter((s) => s.expenseId !== expenseId);
      return expenseId;
    }),

  listRecurringExpenses: (gymId: string) =>
    read((db) => (db.recurringExpenses ?? []).filter((r) => r.gymId === gymId).sort((a, b) => a.day - b.day || b.amount - a.amount)),

  /** A cost that comes every month. If its day has come this month, this month's is added right away. */
  addRecurringExpense: (gymId: string, input: RecurringExpenseInput) =>
    write((db): RecurringExpense => {
      if (!Number.isInteger(input.day) || input.day < 1 || input.day > 28) throw new AppError('errors.invalidInput');
      const r: RecurringExpense = { ...cleanExpense(db, gymId, input), id: id('rx'), gymId, lastMonth: null };
      db.recurringExpenses = [...(db.recurringExpenses ?? []), r];
      addDueExpenses(db, gymId);
      return r;
    }),

  /** Changes the coming months; expenses already added stay as they are. */
  updateRecurringExpense: (recurringId: string, input: RecurringExpenseInput) =>
    write((db): RecurringExpense => {
      const r = must(db.recurringExpenses?.find((x) => x.id === recurringId));
      if (!Number.isInteger(input.day) || input.day < 1 || input.day > 28) throw new AppError('errors.invalidInput');
      return Object.assign(r, cleanExpense(db, r.gymId, input));
    }),

  /** Stops a monthly cost; expenses already added stay. */
  deleteRecurringExpense: (recurringId: string) =>
    write((db) => {
      must(db.recurringExpenses?.find((x) => x.id === recurringId));
      db.recurringExpenses = db.recurringExpenses!.filter((x) => x.id !== recurringId);
      for (const e of db.expenses ?? []) if (e.recurringId === recurringId) e.recurringId = null;
      return recurringId;
    }),

  /** Income and expenses for the six months up to `month` (yyyy-mm), like profit_report() on Supabase. */
  profitReport: (gymId: string, month: string, branchId?: string | null) =>
    write((db): ProfitReport => {
      addDueExpenses(db, gymId);
      const [y, m] = month.split('-').map(Number);
      const here = (x: { branchId?: string | null }) => !branchId || x.branchId === branchId;
      const spent = (db.expenses ?? []).filter((e) => e.gymId === gymId && here(e));
      const months = Array.from({ length: 6 }, (_, i) => todayKey(new Date(y, m - 6 + i, 1)).slice(0, 7)).map((key) => ({
        month: key,
        income: db.payments.filter((p) => p.gymId === gymId && here(p) && todayKey(new Date(p.paidAt)).startsWith(key)).reduce((s, p) => s + p.amount, 0)
          + (db.sales ?? []).filter((x) => x.gymId === gymId && here(x) && todayKey(new Date(x.soldAt)).startsWith(key)).reduce((s, x) => s + x.total, 0),
        expenses: spent.filter((e) => e.spentOn.startsWith(key)).reduce((s, e) => s + e.amount, 0),
      }));
      const byCategory = new Map<Expense['category'], number>();
      for (const e of spent.filter((x) => x.spentOn.startsWith(month))) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
      return {
        months,
        byCategory: [...byCategory].map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category)),
        shared: branchId ? (db.expenses ?? []).filter((e) => e.gymId === gymId && !e.branchId && e.spentOn.startsWith(month))
          .reduce((s, e) => s + e.amount, 0) : 0,
      };
    }),

  // ---------- Cash close ----------
  /** The drawer at a branch since its last close. The money only for the owner: the front desk counts blind. */
  cashDrawer: (gymId: string, userId: string, branchId?: string | null) =>
    read((db): CashDrawer => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role !== 'member'), 'errors.notAllowed');
      const branch = must(branchFor(db, gymId, branchId) ?? undefined, 'errors.invalidInput');
      const s = cashSince(db, branch);
      const last = (db.cashCloses ?? []).filter((c) => c.branchId === branch).sort((a, b) => a.closedAt.localeCompare(b.closedAt)).at(-1);
      const base = { branchId: branch, since: s.openedAt, closedBefore: !!last, lastBy: s.lastBy, lastNote: last?.note || null };
      return me.role !== 'owner' ? base
        : {
          ...base, opening: s.opening, cashIn: s.open.reduce((t, p) => t + p.amount, 0), payments: s.open.length,
          shopIn: s.openSales.reduce((t, x) => t + x.total, 0), sales: s.openSales.length,
        };
    }),

  /** Closes the drawer: what was counted and taken out, and what was paid out of it (added as expenses). */
  closeCash: (gymId: string, userId: string, input: CashCloseInput) =>
    write((db): CashClose => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role !== 'member'), 'errors.notAllowed');
      const done = input.requestId && db.cashCloses?.find((c) => c.requestId === input.requestId);
      if (done) return done;
      const branch = must(branchFor(db, gymId, input.branchId) ?? undefined, 'errors.invalidInput');
      const whole = (n: number, max = 1_000_000_000) => Number.isInteger(n) && n >= 0 && n <= max;
      if (!whole(input.counted) || !whole(input.taken) || input.taken > input.counted || input.note.length > 200 || input.paidOut.length > 10
        || input.paidOut.some((x) => !whole(x.amount) || x.amount < 1 || !EXPENSE_CATEGORIES.includes(x.category) || x.note.length > 200)) {
        throw new AppError('errors.invalidInput');
      }
      const s = cashSince(db, branch);
      const cashIn = s.open.reduce((t, p) => t + p.amount, 0);
      const shopIn = s.openSales.reduce((t, x) => t + x.total, 0);
      const paidOut = input.paidOut.reduce((t, x) => t + x.amount, 0);
      const expected = s.opening + cashIn + shopIn - paidOut;
      const c: CashClose = {
        id: id('cc'), gymId, branchId: branch, closedBy: me.id, openedAt: s.openedAt, closedAt: new Date().toISOString(),
        opening: s.opening, cashIn, payments: s.open.length, shopIn, sales: s.openSales.length, paidOut, expected, counted: input.counted,
        difference: input.counted - expected, taken: input.taken, note: input.note.trim(), requestId: input.requestId,
      };
      db.cashCloses = [...(db.cashCloses ?? []), c];
      for (const p of s.open) p.cashCloseId = c.id;
      for (const x of s.openSales) x.cashCloseId = c.id;
      const paid = input.paidOut.map((x): Expense => ({
        id: id('ex'), gymId, branchId: branch, category: x.category, amount: x.amount, spentOn: todayKey(), note: x.note.trim(),
        recurringId: null, cashCloseId: c.id, createdAt: c.closedAt,
      }));
      db.expenses = [...(db.expenses ?? []), ...paid];
      logActivity(db, gymId, 'cashClose', {
        branchId: branch, amount: c.counted, flagged: c.difference < 0, at: c.closedAt,
        detail: { expected: c.expected, difference: c.difference, taken: c.taken, closeId: c.id },
      });
      for (const e of paid) {
        logActivity(db, gymId, 'expenseAdded', { branchId: branch, amount: e.amount, detail: { category: e.category, note: e.note, day: e.spentOn, drawer: true } });
      }
      return c;
    }),

  /** A month's closes (yyyy-mm), newest first: all of them for the owner, their own for the front desk. */
  listCashCloses: (gymId: string, userId: string, month: string) =>
    read((db) => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId));
      return (db.cashCloses ?? [])
        .filter((c) => c.gymId === gymId && (me.role === 'owner' || c.closedBy === me.id) && todayKey(new Date(c.closedAt)).startsWith(month))
        .sort((a, b) => b.closedAt.localeCompare(a.closedAt));
    }),

  // ---------- Shop ----------
  /** What the front desk sells; the ones taken off the shop last. */
  listProducts: (gymId: string) =>
    read((db) => (db.products ?? []).filter((x) => x.gymId === gymId)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.createdAt.localeCompare(b.createdAt))),

  /** Adds a product (with its starting stock) or changes one (not its stock). */
  saveProduct: (gymId: string, input: ProductInput, productId?: string) =>
    write((db): Product => {
      const name = input.name.trim();
      if (!name || name.length > 60 || !Number.isInteger(input.price) || input.price < 1 || input.price > 100_000_000
        || !Number.isInteger(input.lowAt) || input.lowAt < 0 || input.lowAt > 10_000) throw new AppError('errors.invalidInput');
      if (productId) {
        const x = must(db.products?.find((p) => p.id === productId));
        return Object.assign(x, { name, price: input.price, lowAt: input.lowAt, active: input.active ?? x.active });
      }
      const stock = input.stock ?? null;
      if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000)) throw new AppError('errors.invalidInput');
      const x: Product = { id: id('pr'), gymId, name, price: input.price, stock, lowAt: input.lowAt, active: true, createdAt: new Date().toISOString() };
      db.products = [...(db.products ?? []), x];
      return x;
    }),

  /** Adds stock; with a cost, also a "stock" expense. */
  restockProduct: (productId: string, qty: number, cost?: number | null) =>
    write((db): Product => {
      const x = must(db.products?.find((p) => p.id === productId));
      if (x.stock === null || !Number.isInteger(qty) || qty < 1 || qty > 10_000 || (cost != null && (!Number.isInteger(cost) || cost < 1))) {
        throw new AppError('errors.invalidInput');
      }
      x.stock += qty;
      if (cost != null) {
        db.expenses = [...(db.expenses ?? []), {
          id: id('ex'), gymId: x.gymId, branchId: null, category: 'stock', amount: cost, spentOn: todayKey(), note: `${x.name} × ${qty}`,
          recurringId: null, createdAt: new Date().toISOString(),
        }];
      }
      return x;
    }),

  /** The front desk sells. Refused when something has run out. Like sell() on Supabase. */
  sell: (gymId: string, userId: string, lines: SaleLine[], method: PaymentMethod, branchId?: string | null, desk: DeskOptions = {}) =>
    write((db): Sale => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role !== 'member'), 'errors.notAllowed');
      const done = desk.requestId && db.sales?.find((x) => x.requestId === desk.requestId);
      if (done) return done;
      if (lines.length < 1 || lines.length > 20 || lines.some((l) => !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 100)) {
        throw new AppError('errors.invalidInput');
      }
      const qty = new Map<string, number>();
      for (const l of lines) qty.set(l.productId, (qty.get(l.productId) ?? 0) + l.qty);
      const picked = [...qty].map(([pid, n]) => {
        const x = must(db.products?.find((p) => p.id === pid && p.gymId === gymId && p.active));
        if (x.stock !== null && x.stock < n) throw new AppError('errors.outOfStock');
        return { x, n };
      });
      for (const { x, n } of picked) if (x.stock !== null) x.stock -= n;
      const sale: Sale = {
        id: id('sa'), gymId, branchId: branchFor(db, gymId, branchId, me.branchId), soldBy: me.id, method,
        total: picked.reduce((t, { x, n }) => t + x.price * n, 0), soldAt: deskTime(desk.at).toISOString(),
        items: picked.map(({ x, n }) => ({ productId: x.id, name: x.name, price: x.price, qty: n })), requestId: desk.requestId,
      };
      db.sales = [...(db.sales ?? []), sale];
      return sale;
    }),

  /** Takes a sale back: the stock comes back. Not once a cash close counted it. */
  undoSale: (saleId: string) =>
    write((db) => {
      const sale = must(db.sales?.find((x) => x.id === saleId));
      if (sale.cashCloseId) throw new AppError('errors.saleClosed');
      for (const i of sale.items) {
        const x = db.products?.find((p) => p.id === i.productId);
        if (x && x.stock !== null) x.stock += i.qty;
      }
      db.sales = db.sales!.filter((x) => x.id !== saleId);
      logActivity(db, sale.gymId, 'saleUndone', { branchId: sale.branchId, amount: sale.total, flagged: true, detail: { method: sale.method, soldAt: sale.soldAt } });
      // A day pass is a sale: taking the sale back takes the pass and its visits back.
      const passIds = new Set((db.dayPasses ?? []).filter((d) => d.saleId === saleId).map((d) => d.id));
      db.dayPasses = db.dayPasses?.filter((d) => !passIds.has(d.id));
      db.dayPassVisits = db.dayPassVisits?.filter((v) => !passIds.has(v.passId));
      return saleId;
    }),

  /** One day's sales (yyyy-mm-dd), newest first. */
  listSales: (gymId: string, day: string) =>
    read((db) => (db.sales ?? []).filter((x) => x.gymId === gymId && todayKey(new Date(x.soldAt)) === day)
      .sort((a, b) => b.soldAt.localeCompare(a.soldAt))),

  /** The month's shop sales (yyyy-mm). */
  shopReport: (gymId: string, month: string, branchId?: string | null) =>
    read((db): ShopReport => {
      const sales = (db.sales ?? []).filter((x) => x.gymId === gymId && (!branchId || x.branchId === branchId)
        && todayKey(new Date(x.soldAt)).startsWith(month));
      const byName = new Map<string, { name: string; qty: number; amount: number }>();
      for (const i of sales.flatMap((x) => x.items)) {
        const row = byName.get(i.name) ?? { name: i.name, qty: 0, amount: 0 };
        row.qty += i.qty; row.amount += i.qty * i.price;
        byName.set(i.name, row);
      }
      return {
        total: sales.reduce((t, x) => t + x.total, 0), sales: sales.length,
        products: [...byName.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)).slice(0, 10),
      };
    }),

  // ---------- Personal training ----------
  listPtPackages: (gymId: string) =>
    read((db) => (db.ptPackages ?? []).filter((k) => k.gymId === gymId)),

  /** Adds a pack the gym sells, or changes one (`packageId`). Packs already sold keep their terms. */
  savePtPackage: (gymId: string, input: PtPackageInput, packageId?: string) =>
    write((db): PtPackage => {
      const name = input.name.trim();
      if (!name) throw new AppError('errors.required');
      const whole = (n: number | null, lo: number, hi: number) => n != null && Number.isInteger(n) && n >= lo && n <= hi;
      if (name.length > 60 || !whole(input.sessions, 1, 100) || !whole(input.price, 0, 100_000_000)
        || (input.days != null && !whole(input.days, 1, 730))) throw new AppError('errors.invalidInput');
      const clean = { name, sessions: input.sessions, price: input.price, days: input.days ?? null };
      if (packageId) return Object.assign(must(db.ptPackages?.find((k) => k.id === packageId)), clean);
      const k: PtPackage = { id: id('ptk'), gymId, ...clean };
      db.ptPackages = [...(db.ptPackages ?? []), k];
      return k;
    }),

  deletePtPackage: (packageId: string) =>
    write((db) => {
      must(db.ptPackages?.find((k) => k.id === packageId));
      db.ptPackages = db.ptPackages!.filter((k) => k.id !== packageId);
      return packageId;
    }),

  /** One member's packs, newest first. */
  listPtPacks: (memberId: string) =>
    read((db) => (db.ptPacks ?? []).filter((k) => k.memberId === memberId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  /** One member's training sessions, newest first. */
  listPtSessions: (memberId: string) =>
    read((db) => (db.ptSessions ?? []).filter((s) => s.memberId === memberId).sort((a, b) => b.at.localeCompare(a.at))),

  /** Sells a pack: a payment for sessions (the membership is not extended) and the member's copy of the pack. */
  sellPtPack: (memberId: string, input: {
    packageId: string; method: PaymentMethod; coach?: string; amount?: number; proof?: string; transactionNo?: string;
    allowRepeat?: boolean; branchId?: string | null;
  }) =>
    write((db): PtPack => {
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      const k = must(db.ptPackages?.find((x) => x.id === input.packageId && x.gymId === member.gymId));
      const price = input.amount ?? k.price;
      const coach = (input.coach ?? '').trim();
      if (price < 0 || coach.length > 60) throw new AppError('errors.invalidInput');
      const transactionNo = input.method === 'cash' ? undefined
        : checkTransactionNo(db, member.gymId, input.method, input.transactionNo, input.allowRepeat);
      const now = new Date().toISOString();
      const payment = {
        id: id('p'), gymId: member.gymId, memberId, amount: price, method: input.method, ptSessions: k.sessions,
        paidAt: now, proof: input.proof, transactionNo, branchId: branchFor(db, member.gymId, input.branchId, member.branchId),
      };
      addPayment(db, payment);
      const pack: PtPack = {
        id: id('pt'), gymId: member.gymId, memberId, name: k.name, coach, sessions: k.sessions, used: 0, price,
        endsOn: k.days ? todayKey(addDays(new Date(), k.days - 1)) : null, paymentId: payment.id, createdAt: now,
      };
      db.ptPacks = [...(db.ptPacks ?? []), pack];
      return pack;
    }),

  /** Ticks one session off a pack, with the coach who took it (default: the pack's coach). */
  tickPtSession: (packId: string, coach?: string, desk: DeskOptions = {}) =>
    write((db): PtPack => {
      const k = must(db.ptPacks?.find((x) => x.id === packId));
      if (desk.requestId && db.ptSessions?.some((s) => s.requestId === desk.requestId)) return k;
      const when = deskTime(desk.at);
      if (k.used >= k.sessions) throw new AppError('errors.ptUsedUp');
      if (k.endsOn && k.endsOn < todayKey(when)) throw new AppError('errors.ptExpired');
      const who = coach?.trim() || k.coach;
      if (who.length > 60) throw new AppError('errors.invalidInput');
      db.ptSessions = [...(db.ptSessions ?? []),
        { id: id('pts'), gymId: k.gymId, packId: k.id, memberId: k.memberId, coach: who, at: when.toISOString(), requestId: desk.requestId }];
      k.used++;
      return k;
    }),

  /** Takes back the latest session of a pack, within a day. */
  undoPtSession: (sessionId: string) =>
    write((db): PtPack => {
      const s = must(db.ptSessions?.find((x) => x.id === sessionId));
      const k = must(db.ptPacks?.find((x) => x.id === s.packId));
      if (Date.now() - new Date(s.at).getTime() > 86_400_000
        || db.ptSessions!.some((x) => x.packId === s.packId && x.at > s.at)) throw new AppError('errors.ptUndoLate');
      db.ptSessions = db.ptSessions!.filter((x) => x !== s);
      k.used--;
      logActivity(db, s.gymId, 'ptUndone', { memberId: s.memberId, flagged: true, detail: { coach: s.coach, took: s.at } });
      return k;
    }),

  /** The owner's training numbers for a month (yyyy-mm), like pt_report() on Supabase. */
  ptReport: (gymId: string, month: string) =>
    read((db): PtReport => {
      const coaches = new Map<string, PtReport['coaches'][number] & { people: Set<string> }>();
      const row = (coach: string) => {
        const r = coaches.get(coach) ?? { coach, sessions: 0, members: 0, packs: 0, income: 0, people: new Set<string>() };
        coaches.set(coach, r);
        return r;
      };
      for (const s of (db.ptSessions ?? []).filter((x) => x.gymId === gymId && todayKey(new Date(x.at)).startsWith(month))) {
        const r = row(s.coach);
        r.sessions++;
        r.people.add(s.memberId);
      }
      for (const k of (db.ptPacks ?? []).filter((x) => x.gymId === gymId && todayKey(new Date(x.createdAt)).startsWith(month))) {
        const r = row(k.coach);
        r.packs++;
        r.income += k.price;
      }
      const today = todayKey();
      const open = (db.ptPacks ?? []).filter((k) => k.gymId === gymId && k.used < k.sessions && (!k.endsOn || k.endsOn >= today));
      return {
        coaches: [...coaches.values()].map(({ people, ...r }) => ({ ...r, members: people.size }))
          .sort((a, b) => b.sessions - a.sessions || b.income - a.income || a.coach.localeCompare(b.coach)),
        owed: open.reduce((n, k) => n + k.sessions - k.used, 0),
        open: open.length,
      };
    }),

  // ---------- Renewal reminders ----------
  listReminders: (gymId: string) =>
    read((db) => (db.reminders ?? [])
      .filter((r) => db.users.some((u) => u.id === r.memberId && u.gymId === gymId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  /** Records that the owner or front desk (`userId`) reminded a member to renew, or about what they owe. */
  logReminder: (memberId: string, channel: ReminderChannel, userId: string, kind: 'renewal' | 'owed' = 'renewal') =>
    write((db) => {
      must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      const reminder: Reminder = { id: id('rm'), memberId, sentBy: userId, channel, createdAt: new Date().toISOString(), kind };
      db.reminders = [...(db.reminders ?? []), reminder];
      return reminder;
    }),

  // ---------- Staff attendance and salary ----------
  getStaffPay: (staffId: string) =>
    read((db): StaffPay | null => db.staffPay?.find((x) => x.staffId === staffId) ?? null),

  setStaffPay: (staffId: string, salary: number | null, shiftStart: string | null) =>
    write((db): StaffPay => {
      must(db.users.find((u) => u.id === staffId && u.role === 'staff'), 'errors.notAllowed');
      if (salary !== null && (!Number.isInteger(salary) || salary < 0 || salary > 100_000_000)) throw new AppError('errors.invalidInput');
      if (shiftStart !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(shiftStart)) throw new AppError('errors.invalidInput');
      const row: StaffPay = { staffId, salary, shiftStart };
      db.staffPay = [...(db.staffPay ?? []).filter((x) => x.staffId !== staffId), row];
      return row;
    }),

  /** A staff member's shifts that started in a month (yyyy-mm), and the open one, newest first. */
  listStaffShifts: (staffId: string, month: string) =>
    read((db): StaffShift[] => (db.staffShifts ?? [])
      .filter((s) => s.staffId === staffId && (s.clockOut === null || todayKey(new Date(s.clockIn)).startsWith(month)))
      .sort((a, b) => b.clockIn.localeCompare(a.clockIn))),

  clockIn: (userId: string, code: string) =>
    write((db): StaffShift => {
      const me = must(db.users.find((u) => u.id === userId));
      if (me.role !== 'staff') throw new AppError('errors.notAllowed');
      const branch = branchForCode(db, me.gymId, code);
      const now = new Date();
      const today = todayKey(now);
      const shifts = (db.staffShifts ??= []);
      const open = shifts.find((s) => s.staffId === userId && s.clockOut === null);
      if (open) {
        if (todayKey(new Date(open.clockIn)) === today) throw new AppError('errors.alreadyClockedIn');
        Object.assign(open, { clockOut: open.clockIn, forgot: true });
      }
      const start = db.staffPay?.find((x) => x.staffId === userId)?.shiftStart;
      let lateMinutes = 0;
      if (start && !shifts.some((s) => s.staffId === userId && todayKey(new Date(s.clockIn)) === today)) {
        const [h, mi] = start.split(':').map(Number);
        lateMinutes = Math.max(0, Math.floor((now.getHours() * 60 + now.getMinutes()) - (h * 60 + mi)));
      }
      const shift: StaffShift = {
        id: id('sh'), gymId: me.gymId, staffId: userId, branchId: branch.id, clockIn: now.toISOString(), clockOut: null, lateMinutes, forgot: false,
      };
      shifts.push(shift);
      return shift;
    }),

  clockOut: (userId: string) =>
    write((db): StaffShift => {
      const open = db.staffShifts?.find((s) => s.staffId === userId && s.clockOut === null);
      if (!open) throw new AppError('errors.notClockedIn');
      open.clockOut = new Date().toISOString();
      return open;
    }),

  staffMonth: (gymId: string, month: string) =>
    read((db): StaffMonthRow[] => db.users.filter((u) => u.gymId === gymId && u.role === 'staff')
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => {
        const shifts = (db.staffShifts ?? []).filter((x) => x.staffId === s.id && todayKey(new Date(x.clockIn)).startsWith(month));
        const pay = db.staffPay?.find((x) => x.staffId === s.id);
        const paid = db.salaryPayments?.find((x) => x.staffId === s.id && x.month === month);
        return {
          staffId: s.id, name: s.name, branchId: s.branchId ?? null, salary: pay?.salary ?? null, shiftStart: pay?.shiftStart ?? null,
          days: new Set(shifts.map((x) => todayKey(new Date(x.clockIn)))).size,
          minutes: shifts.filter((x) => x.clockOut && !x.forgot)
            .reduce((n, x) => n + Math.floor((new Date(x.clockOut!).getTime() - new Date(x.clockIn).getTime()) / MINUTE), 0),
          lateDays: shifts.filter((x) => x.lateMinutes > 0).length,
          onShift: (db.staffShifts ?? []).some((x) => x.staffId === s.id && x.clockOut === null),
          paid: paid ? { amount: paid.amount, paidAt: paid.createdAt } : null,
        };
      })),

  /** The owner pays a month's salary: it is added to expenses as a salary cost at the staff member's branch. */
  paySalary: (staffId: string, month: string, amount: number) =>
    write((db): SalaryPayment => {
      const s = must(db.users.find((u) => u.id === staffId && u.role === 'staff'), 'errors.notAllowed');
      if (!Number.isInteger(amount) || amount < 1 || amount > 100_000_000) throw new AppError('errors.invalidInput');
      if (db.salaryPayments?.some((x) => x.staffId === staffId && x.month === month)) throw new AppError('errors.salaryPaid');
      const now = new Date().toISOString();
      const e: Expense = {
        id: id('ex'), gymId: s.gymId, branchId: s.branchId ?? null, category: 'salary', amount, spentOn: todayKey(),
        note: `${s.name} · ${month}`, recurringId: null, createdAt: now,
      };
      db.expenses = [...(db.expenses ?? []), e];
      const pay: SalaryPayment = { id: id('sp'), gymId: s.gymId, staffId, month, amount, expenseId: e.id, createdAt: now };
      db.salaryPayments = [...(db.salaryPayments ?? []), pay];
      return pay;
    }),

  // ---------- Day passes ----------
  /** The owner sets the passes the front desk sells ([] for none). Like set_day_pass_options(). */
  setDayPassOptions: (gymId: string, options: DayPassOption[]) =>
    write((db): Gym => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      const ok = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
      const clean = options.map((o) => ({ ...o, name: o.name.trim() }));
      if (clean.length > 4 || clean.some((o) => !o.name || o.name.length > 40 || !ok(o.visits, 1, 100) || !ok(o.days, 1, 365)
        || !ok(o.price, 1, 100_000_000) || o.visits > o.days)
        || new Set(clean.map((o) => o.name.toLowerCase())).size !== clean.length) {
        throw new AppError('errors.invalidInput');
      }
      gym.dayPasses = clean.map(({ name, visits, days, price }) => ({ name, visits, days, price }));
      return gym;
    }),

  /** Passes that can still be used, and those that ended in the last 30 days, newest first. */
  listDayPasses: (gymId: string) =>
    read((db): DayPass[] => {
      const since = todayKey(addDays(new Date(), -30));
      return (db.dayPasses ?? []).filter((d) => d.gymId === gymId && d.lastDay >= since).map((d) => ({
        ...d,
        lastVisitAt: (db.dayPassVisits ?? []).filter((v) => v.passId === d.id).map((v) => v.at).sort().at(-1) ?? null,
      })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }),

  /** The front desk sells a pass to a visitor; the sale is the first visit. Like sell_day_pass(). */
  sellDayPass: (gymId: string, userId: string, input: { pass: string; name: string; phone: string; method: PaymentMethod; branchId?: string | null }, desk: DeskOptions = {}) =>
    write((db): DayPass => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role !== 'member'), 'errors.notAllowed');
      const done = desk.requestId && db.dayPasses?.find((x) => x.requestId === desk.requestId);
      if (done) return done;
      const opt = db.gyms.find((g) => g.id === gymId)?.dayPasses?.find((o) => o.name === input.pass);
      if (!opt) throw new AppError('errors.passNotSold');
      const name = input.name.trim();
      if (!name || name.length > 60) throw new AppError('errors.invalidInput');
      const phone = input.phone.trim();
      if (phone && !isMyanmarMobile(phone)) throw new AppError('errors.invalidPhone');
      const when = deskTime(desk.at);
      const branchId = branchFor(db, gymId, input.branchId, me.branchId);
      const sale: Sale = {
        id: id('sa'), gymId, branchId, soldBy: me.id, method: input.method, total: opt.price, soldAt: when.toISOString(),
        items: [{ productId: null, name: opt.name, price: opt.price, qty: 1 }],
      };
      db.sales = [...(db.sales ?? []), sale];
      const pass: DayPass = {
        id: id('dp'), gymId, branchId, saleId: sale.id, soldBy: me.id, pass: opt.name, visits: opt.visits, price: opt.price, name, phone,
        lastDay: todayKey(addDays(when, opt.days - 1)), used: 1, createdAt: when.toISOString(), lastVisitAt: when.toISOString(),
        requestId: desk.requestId,
      };
      db.dayPasses = [...(db.dayPasses ?? []), pass];
      db.dayPassVisits = [...(db.dayPassVisits ?? []), { id: id('dv'), passId: pass.id, gymId, branchId, at: pass.createdAt, byId: me.id }];
      return pass;
    }),

  /** A visitor comes back on a pass of several visits: once a day, until it is used up or ends. */
  useDayPass: (passId: string, userId: string, branchId?: string | null, desk: DeskOptions = {}) =>
    write((db): DayPass => {
      const pass = must(db.dayPasses?.find((d) => d.id === passId));
      const me = must(db.users.find((u) => u.id === userId && u.gymId === pass.gymId && u.role !== 'member'), 'errors.notFound');
      if (desk.requestId && db.dayPassVisits?.some((v) => v.requestId === desk.requestId)) return pass;
      const when = deskTime(desk.at);
      const day = todayKey(when);
      if (day > pass.lastDay) throw new AppError('errors.passEnded');
      if (pass.used >= pass.visits) throw new AppError('errors.passUsedUp');
      if (db.dayPassVisits?.some((v) => v.passId === pass.id && todayKey(new Date(v.at)) === day)) throw new AppError('errors.alreadyCheckedIn');
      db.dayPassVisits = [...(db.dayPassVisits ?? []), {
        id: id('dv'), passId: pass.id, gymId: pass.gymId, branchId: branchFor(db, pass.gymId, branchId, me.branchId ?? pass.branchId),
        at: when.toISOString(), byId: me.id, requestId: desk.requestId,
      }];
      pass.used += 1;
      pass.lastVisitAt = when.toISOString();
      return pass;
    }),

  /** The owner's month (yyyy-mm) of day passes. */
  dayPassReport: (gymId: string, month: string, branchId?: string | null) =>
    read((db): DayPassReport => {
      const inBranch = (b: string | null) => !branchId || b === branchId;
      const sold = (db.dayPasses ?? []).filter((d) => d.gymId === gymId && inBranch(d.branchId) && todayKey(new Date(d.createdAt)).startsWith(month));
      const byPass = new Map<string, { pass: string; sold: number; amount: number }>();
      for (const d of sold) {
        const row = byPass.get(d.pass) ?? { pass: d.pass, sold: 0, amount: 0 };
        row.sold += 1; row.amount += d.price;
        byPass.set(d.pass, row);
      }
      const joined = new Set(sold.filter((d) => d.phone && db.users.some((u) => u.gymId === gymId && u.role === 'member'
        && phoneKey(u.phone) === phoneKey(d.phone) && u.createdAt > d.createdAt)).map((d) => phoneKey(d.phone)));
      return {
        sold: sold.length, income: sold.reduce((t, d) => t + d.price, 0),
        visits: (db.dayPassVisits ?? []).filter((v) => v.gymId === gymId && inBranch(v.branchId) && todayKey(new Date(v.at)).startsWith(month)).length,
        visitors: new Set(sold.map((d) => (d.phone ? phoneKey(d.phone) : d.id))).size,
        joined: joined.size,
        byPass: [...byPass.values()].sort((a, b) => b.amount - a.amount || a.pass.localeCompare(b.pass)),
      };
    }),

  // ---------- Birthdays and milestones ----------
  /** The owner sets the free days the desk may give on a birthday (0: no gift). */
  setBirthdayGift: (gymId: string, days: number) =>
    write((db): Gym => {
      if (!Number.isInteger(days) || days < 0 || days > 30) throw new AppError('errors.invalidInput');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.birthdayGiftDays = days;
      return gym;
    }),

  /** The gym's occasions around today, and who greeted each one already. */
  listCelebrations: (gymId: string) =>
    read((db): Celebration[] => findOccasions(
      db.users.filter((u) => u.gymId === gymId), db.checkIns.filter((c) => c.gymId === gymId), db.payments.filter((p) => p.gymId === gymId),
    ).map((o) => {
      const done = db.celebrations?.find((c) => c.memberId === o.memberId && c.kind === o.kind && c.value === o.value);
      return done ? { ...o, greetedAt: done.createdAt, greetedBy: done.sentBy, channel: done.channel, giftDays: done.giftDays } : o;
    })),

  /** The desk (`userId`) greets a member for an occasion, once; on a birthday `gift` adds the owner's free days. */
  celebrate: (memberId: string, input: { kind: OccasionKind; value: number; channel: 'sms' | 'viber' | 'app'; gift?: boolean }, userId: string) =>
    write((db): CelebrationLog => {
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      must(db.users.find((u) => u.id === userId && u.gymId === member.gymId && u.role !== 'member'), 'errors.notAllowed');
      const gym = must(db.gyms.find((g) => g.id === member.gymId));
      const o = findOccasions([member], db.checkIns, db.payments).find((x) => x.kind === input.kind && x.value === input.value);
      if (!o) throw new AppError('errors.notOccasion');
      if (db.celebrations?.some((c) => c.memberId === memberId && c.kind === input.kind && c.value === input.value)) {
        throw new AppError('errors.alreadyGreeted');
      }
      let giftDays = 0;
      if (input.gift) {
        if (input.kind !== 'birthday' || !gym.birthdayGiftDays) throw new AppError('errors.invalidInput');
        giftDays = gym.birthdayGiftDays;
        const end = member.membershipEnd ? new Date(member.membershipEnd) : new Date();
        member.membershipEnd = addDays(end > new Date() ? end : new Date(), giftDays).toISOString();
      }
      const log: CelebrationLog = {
        id: id('cb'), gymId: gym.id, memberId, kind: input.kind, value: input.value, onDate: o.onDate, channel: input.channel,
        giftDays, sentBy: userId, createdAt: new Date().toISOString(),
      };
      db.celebrations = [...(db.celebrations ?? []), log];
      notify(db, [member.id], 'celebration', { kind: input.kind, value: input.value, gym: gym.name, days: giftDays, path: '/member/today' });
      return log;
    }),

  // ---------- Paying in parts ----------
  /** The owner lets the front desk take part payments, or stops it (what is owed can still be paid). */
  setAllowOwing: (gymId: string, allow: boolean) =>
    write((db): Gym => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.allowOwing = allow;
      return gym;
    }),

  /** A payment toward what a renewal left owed, up to what is left. Returns what is still owed after it. */
  payOwed: (paymentId: string, input: {
    amount: number; method: PaymentMethod; proof?: string; transactionNo?: string; allowRepeat?: boolean; branchId?: string | null;
  } & DeskOptions) =>
    write((db): number => {
      const done = input.requestId && db.payments.find((p) => p.requestId === input.requestId);
      if (done) return owedLeft(db, done.paysOff ?? '');
      const r = must(db.payments.find((p) => p.id === paymentId && p.memberId));
      const member = must(db.users.find((u) => u.id === r.memberId));
      if (!Number.isInteger(input.amount) || input.amount < 1) throw new AppError('errors.invalidInput');
      const left = owedLeft(db, r.id);
      if (left === 0) throw new AppError('errors.owedPaid');
      if (input.amount > left) throw new AppError('errors.owedTooMuch');
      const transactionNo = input.method === 'cash' ? undefined
        : checkTransactionNo(db, r.gymId, input.method, input.transactionNo, input.allowRepeat);
      addPayment(db, {
        id: id('p'), gymId: r.gymId, memberId: member.id, amount: input.amount, method: input.method, paysOff: r.id,
        paidAt: deskTime(input.at).toISOString(), proof: input.proof, transactionNo,
        branchId: branchFor(db, r.gymId, input.branchId, member.branchId), requestId: input.requestId,
      });
      notify(db, [member.id], 'owedPaid', { amount: input.amount, left: left - input.amount, path: '/member/me' });
      return left - input.amount;
    }),

  // ---------- Lockers ----------
  /** The owner sets the monthly rent of a locker (0: not set). */
  setLockerPrice: (gymId: string, price: number) =>
    write((db): Gym => {
      if (!Number.isInteger(price) || price < 0 || price > 10_000_000) throw new AppError('errors.invalidInput');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.lockerPrice = price;
      return gym;
    }),

  /** The gym's lockers (taken off ones too: they keep their history). */
  listLockers: (gymId: string) => read((db): Locker[] => (db.lockers ?? []).filter((l) => l.gymId === gymId)),

  /** Rentals still running or still to come; with `memberId`, only that member's. */
  listLockerRentals: (gymId: string, memberId?: string) =>
    read((db): LockerRental[] => liveRentals((db.lockerRentals ?? []).filter((r) => r.gymId === gymId && (!memberId || r.memberId === memberId)))),

  /** The owner adds lockers by number at a branch (default: the first). Returns how many. */
  addLockers: (gymId: string, numbers: string[], branchId?: string | null) =>
    write((db): number => {
      if (numbers.length < 1 || numbers.length > 200) throw new AppError('errors.invalidInput');
      const branch = branchFor(db, gymId, branchId);
      const at = new Date().toISOString();
      const added: Locker[] = [];
      for (const raw of numbers) {
        const number = raw.trim();
        if (number.length < 1 || number.length > 10) throw new AppError('errors.invalidInput');
        if ([...(db.lockers ?? []), ...added].some((l) => l.active && l.branchId === branch && l.number.toLowerCase() === number.toLowerCase())) {
          throw new AppError('errors.lockerExists');
        }
        added.push({ id: id('lk'), gymId, branchId: branch, number, active: true, createdAt: at });
      }
      db.lockers = [...(db.lockers ?? []), ...added];
      return added.length;
    }),

  /** The owner takes a locker away: deleted if never rented, else kept but taken off. Not while rented. */
  removeLocker: (lockerId: string) =>
    write((db): string => {
      const locker = must(db.lockers?.find((l) => l.id === lockerId));
      const rentals = (db.lockerRentals ?? []).filter((r) => r.lockerId === lockerId);
      if (liveRentals(rentals).length > 0) throw new AppError('errors.lockerTaken');
      if (rentals.length > 0) locker.active = false;
      else db.lockers = db.lockers?.filter((l) => l.id !== lockerId);
      return lockerId;
    }),

  /**
   * The desk (`userId`) rents a locker to a member for some months, paid `amount`. A free locker starts
   * today; the member's own locker is extended from the day after it ends.
   */
  rentLocker: (lockerId: string, memberId: string, input: {
    months: number; amount: number; method: PaymentMethod; transactionNo?: string; allowRepeat?: boolean;
  } & DeskOptions, userId: string) =>
    write((db): LockerRental => {
      const done = input.requestId && db.lockerRentals?.find((r) => r.requestId === input.requestId);
      if (done) return done;
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      must(db.users.find((u) => u.id === userId && u.gymId === member.gymId && u.role !== 'member'), 'errors.notAllowed');
      const locker = must(db.lockers?.find((l) => l.id === lockerId && l.gymId === member.gymId), 'errors.notAllowed');
      if (!locker.active) throw new AppError('errors.lockerGone');
      if (!Number.isInteger(input.months) || input.months < 1 || input.months > Math.max(...LOCKER_MONTHS)
        || !Number.isInteger(input.amount) || input.amount < 0) throw new AppError('errors.invalidInput');
      const when = deskTime(input.at);
      const today = todayKey(when);
      const live = liveRentals((db.lockerRentals ?? []).filter((r) => r.lockerId === lockerId), today);
      if (live.some((r) => r.fromDate <= today && r.memberId !== memberId)) throw new AppError('errors.lockerTaken');
      const mine = live.filter((r) => r.memberId === memberId).map((r) => r.until).sort().at(-1);
      const from = mine ? nextDay(mine) : today;
      const transactionNo = input.method === 'cash' ? undefined
        : checkTransactionNo(db, member.gymId, input.method, input.transactionNo, input.allowRepeat);
      const payment = {
        id: id('p'), gymId: member.gymId, memberId, amount: input.amount, method: input.method, lockerMonths: input.months,
        paidAt: when.toISOString(), transactionNo, branchId: locker.branchId,
      };
      addPayment(db, payment);
      const rental: LockerRental = {
        id: id('lr'), gymId: member.gymId, lockerId, memberId, paymentId: payment.id, fromDate: from, until: rentalUntil(from, input.months),
        endedAt: null, rentedBy: userId, createdAt: when.toISOString(), requestId: input.requestId,
      };
      db.lockerRentals = [...(db.lockerRentals ?? []), rental];
      return rental;
    }),

  /** The desk takes a locker back before its last day (with any extension after it). No money back. */
  endLockerRental: (rentalId: string) =>
    write((db): LockerRental => {
      const rental = must(db.lockerRentals?.find((r) => r.id === rentalId));
      if (rental.endedAt) return rental;
      const at = new Date().toISOString();
      for (const r of db.lockerRentals ?? []) {
        if (r.lockerId === rental.lockerId && r.memberId === rental.memberId && !r.endedAt && r.until >= rental.fromDate) r.endedAt = at;
      }
      return rental;
    }),

  // ---------- Family memberships ----------
  /** The owner sets the family prices: at most 12, for 2 to 5 people, one per people and months. */
  setFamilyPricing: (gymId: string, prices: FamilyPrice[]) =>
    write((db): Gym => {
      if (prices.length > 12 || prices.some((p) => ![2, 3, 4, 5].includes(p.people) || !Number.isInteger(p.months) || p.months < 1
        || p.months > 36 || !Number.isInteger(p.price) || p.price < 1 || p.price > 100_000_000)) throw new AppError('errors.invalidInput');
      if (new Set(prices.map((p) => `${p.people}-${p.months}`)).size !== prices.length) throw new AppError('errors.familyPriceTwice');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.familyPricing = [...prices].map(({ people, months, price }) => ({ people, months, price }))
        .sort((a, b) => a.people - b.people || a.months - b.months);
      return gym;
    }),

  listFamilies: (gymId: string) => read((db): Family[] => (db.families ?? []).filter((f) => f.gymId === gymId)),

  /** The desk makes a family (no id) or changes one: name, 2 to 5 members, the payer. One family per member. */
  saveFamily: (gymId: string, input: { id?: string; name: string; memberIds: string[]; payerId: string }) =>
    write((db): Family => {
      const ids = [...new Set(input.memberIds)];
      if (ids.length < 2 || ids.length > 5) throw new AppError('errors.familySize');
      const name = input.name.trim();
      if (!name || name.length > 60 || !ids.includes(input.payerId)) throw new AppError('errors.invalidInput');
      const people = ids.map((id) => must(db.users.find((u) => u.id === id && u.gymId === gymId && u.role === 'member'), 'errors.notAllowed'));
      if (people.some((u) => u.familyId && u.familyId !== input.id)) throw new AppError('errors.inFamily');
      let family: Family;
      if (input.id) {
        family = must(db.families?.find((f) => f.id === input.id && f.gymId === gymId), 'errors.notAllowed');
        family.name = name;
        family.payerId = input.payerId;
        for (const u of db.users) if (u.familyId === family.id && !ids.includes(u.id)) u.familyId = null;
      } else {
        family = { id: id('fa'), gymId, name, payerId: input.payerId, createdAt: new Date().toISOString() };
        db.families = [...(db.families ?? []), family];
      }
      for (const u of people) u.familyId = family.id;
      return family;
    }),

  /** The desk breaks a family up; its payments stay. */
  deleteFamily: (familyId: string) =>
    write((db): string => {
      must(db.families?.find((f) => f.id === familyId));
      for (const u of db.users) if (u.familyId === familyId) u.familyId = null;
      db.families = db.families?.filter((f) => f.id !== familyId);
      for (const p of db.payments) if (p.familyId === familyId) p.familyId = null;
      return familyId;
    }),

  /**
   * The desk renews a whole family, paid by the payer. Everyone ends on the same day: `months` after the
   * latest membership end among them that is still ahead, else after the payment.
   */
  renewFamily: (familyId: string, input: {
    months: number; amount: number; method: PaymentMethod; proof?: string; transactionNo?: string; allowRepeat?: boolean;
    branchId?: string | null; owed?: number;
  } & DeskOptions) =>
    write((db): Payment => {
      const done = input.requestId && db.payments.find((p) => p.requestId === input.requestId);
      if (done) return done;
      const family = must(db.families?.find((f) => f.id === familyId));
      const gym = must(db.gyms.find((g) => g.id === family.gymId));
      const people = db.users.filter((u) => u.familyId === family.id);
      if (people.length < 2) throw new AppError('errors.familySize');
      const payer = people.find((u) => u.id === family.payerId);
      if (!payer) throw new AppError('errors.familyNoPayer');
      const owed = input.owed ?? 0;
      if (!Number.isInteger(input.months) || input.months < 1 || input.months > 36 || !Number.isInteger(input.amount) || input.amount < 0
        || !Number.isInteger(owed) || owed < 0 || owed > 100_000_000) throw new AppError('errors.invalidInput');
      if (owed > 0) {
        if (!gym.allowOwing) throw new AppError('errors.owingOff');
        if (input.amount < 1) throw new AppError('errors.invalidInput');
      }
      const when = deskTime(input.at);
      const transactionNo = input.method === 'cash' ? undefined
        : checkTransactionNo(db, gym.id, input.method, input.transactionNo, input.allowRepeat);
      const latest = Math.max(when.getTime(), ...people.map((u) => (u.membershipEnd ? new Date(u.membershipEnd).getTime() : 0)));
      const ends = addMonths(new Date(latest), input.months).toISOString();
      for (const u of people) u.membershipEnd = ends;
      const payment: Payment = {
        id: id('p'), gymId: gym.id, memberId: payer.id, amount: input.amount, method: input.method, months: input.months,
        paidAt: when.toISOString(), proof: input.proof, transactionNo, branchId: branchFor(db, gym.id, input.branchId, payer.branchId),
        requestId: input.requestId, owed, familyId: family.id, familySize: people.length,
      };
      addPayment(db, payment);
      return payment;
    }),

  /** A member's family as they see it: the payer first. */
  myFamily: (memberId: string) =>
    read((db): MyFamilyRow[] => {
      const me = db.users.find((u) => u.id === memberId);
      const family = me?.familyId ? db.families?.find((f) => f.id === me.familyId) : undefined;
      if (!family) return [];
      return db.users.filter((u) => u.familyId === family.id)
        .map((u) => ({ familyName: family.name, name: u.name, payer: u.id === family.payerId, me: u.id === memberId }))
        .sort((a, b) => Number(b.payer) - Number(a.payer) || a.name.localeCompare(b.name));
    }),

  // ---------- Equipment and repairs ----------
  /** The gym's machines (taken off ones too: they keep their repairs). */
  listEquipment: (gymId: string) => read((db): Equipment[] => (db.equipment ?? []).filter((e) => e.gymId === gymId)),

  /** Repairs and services with their cost: the owner's only. */
  listRepairs: (gymId: string) => read((db): EquipmentRepair[] => (db.equipmentRepairs ?? []).filter((r) => r.gymId === gymId)),

  /** The owner adds a machine (no id) or changes one. A service schedule starts today. */
  saveEquipment: (gymId: string, input: { id?: string; name: string; area: string; serviceMonths: number | null; branchId?: string | null }) =>
    write((db): Equipment => {
      const name = input.name.trim();
      const area = input.area.trim();
      if (!name || name.length > 60 || area.length > 40
        || (input.serviceMonths != null && (!Number.isInteger(input.serviceMonths) || input.serviceMonths < 1 || input.serviceMonths > 24))) {
        throw new AppError('errors.invalidInput');
      }
      const today = todayKey();
      if (input.id) {
        const e = must(db.equipment?.find((x) => x.id === input.id && x.gymId === gymId), 'errors.notAllowed');
        return Object.assign(e, {
          name, area, serviceMonths: input.serviceMonths, branchId: branchFor(db, gymId, input.branchId, e.branchId),
          lastService: input.serviceMonths == null ? e.lastService : e.lastService ?? today,
        });
      }
      const e: Equipment = {
        id: id('eq'), gymId, branchId: branchFor(db, gymId, input.branchId), name, area, serviceMonths: input.serviceMonths,
        lastService: input.serviceMonths != null ? today : null, brokenAt: null, brokenNote: null, brokenBy: null, fixedAt: null,
        active: true, createdAt: new Date().toISOString(),
      };
      db.equipment = [...(db.equipment ?? []), e];
      return e;
    }),

  /** The owner takes a machine away: deleted if it has no repairs, else kept but taken off. */
  removeEquipment: (equipmentId: string) =>
    write((db): string => {
      const e = must(db.equipment?.find((x) => x.id === equipmentId));
      if ((db.equipmentRepairs ?? []).some((r) => r.equipmentId === equipmentId)) Object.assign(e, { active: false, brokenAt: null, brokenNote: null });
      else db.equipment = db.equipment?.filter((x) => x.id !== equipmentId);
      return equipmentId;
    }),

  /** The desk (`userId`) marks a machine out of order with what is wrong, or changes the note. */
  reportBroken: (equipmentId: string, note: string, userId: string) =>
    write((db): Equipment => {
      const e = must(db.equipment?.find((x) => x.id === equipmentId && x.active));
      must(db.users.find((u) => u.id === userId && u.gymId === e.gymId && u.role !== 'member'), 'errors.notAllowed');
      if (note.length > 200) throw new AppError('errors.invalidInput');
      if (!e.brokenAt) Object.assign(e, { brokenAt: new Date().toISOString(), brokenBy: userId });
      e.brokenNote = note.trim() || null;
      return e;
    }),

  /** A repair (back in order) or service (serviced today) is done; only the owner adds a cost, saved as a repairs expense. */
  logRepair: (equipmentId: string, input: { kind: 'repair' | 'service'; cost: number; note: string }, userId: string) =>
    write((db): Equipment => {
      const e = must(db.equipment?.find((x) => x.id === equipmentId && x.active));
      const me = must(db.users.find((u) => u.id === userId && u.gymId === e.gymId && u.role !== 'member'), 'errors.notAllowed');
      if (!Number.isInteger(input.cost) || input.cost < 0 || input.cost > 100_000_000 || input.note.length > 200) throw new AppError('errors.invalidInput');
      if (input.cost > 0 && me.role !== 'owner') throw new AppError('errors.notAllowed');
      if (input.kind === 'repair' && !e.brokenAt) throw new AppError('errors.notBroken');
      const today = todayKey();
      const note = input.note.trim();
      let expenseId: string | null = null;
      if (input.cost > 0) {
        const ex: Expense = {
          id: id('ex'), gymId: e.gymId, branchId: e.branchId, category: 'repairs', amount: input.cost, spentOn: today,
          note: `${e.name}${note ? `: ${note}` : ''}`.slice(0, 200), recurringId: null, createdAt: new Date().toISOString(),
        };
        db.expenses = [...(db.expenses ?? []), ex];
        expenseId = ex.id;
      }
      db.equipmentRepairs = [...(db.equipmentRepairs ?? []), {
        id: id('er'), gymId: e.gymId, equipmentId, kind: input.kind, cost: input.cost, note, problem: input.kind === 'repair' ? e.brokenNote : null,
        day: today, expenseId, doneBy: userId, createdAt: new Date().toISOString(),
      }];
      if (input.kind === 'repair') Object.assign(e, { brokenAt: null, brokenNote: null, brokenBy: null, fixedAt: new Date().toISOString() });
      else e.lastService = today;
      return e;
    }),

  // ---------- Win back ----------
  /** The owner sets the comeback offer, or turns it off with null. */
  setComebackOffer: (gymId: string, offer: ComebackOffer | null) =>
    write((db): Gym => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      if (offer) {
        if (offer.until < todayKey()) throw new AppError('errors.offerEnded');
        const max = { percent: 90, amount: 10_000_000, days: 60 }[offer.kind];
        if (!Number.isInteger(offer.value) || offer.value < 1 || offer.value > max) throw new AppError('errors.invalidInput');
      }
      gym.comeback = offer;
      return gym;
    }),

  /** Logs one win-back message for each member it went to. Returns how many. */
  logWinback: (memberIds: string[], channel: ReminderChannel, userId: string) =>
    write((db): number => {
      const ids = [...new Set(memberIds)];
      if (ids.length < 1 || ids.length > 200) throw new AppError('errors.invalidInput');
      const at = new Date().toISOString();
      for (const memberId of ids) {
        must(db.users.find((u) => u.id === memberId && u.role === 'member'));
        db.reminders = [...(db.reminders ?? []), { id: id('rm'), memberId, sentBy: userId, channel, createdAt: at, kind: 'winback' }];
      }
      return ids.length;
    }),

  winbackReport: (gymId: string, month: string) =>
    read((db): WinbackReport => {
      const members = new Set(db.users.filter((u) => u.gymId === gymId).map((u) => u.id));
      const first = new Map<string, string>();
      for (const r of db.reminders ?? []) {
        if (r.kind !== 'winback' || !members.has(r.memberId) || !todayKey(new Date(r.createdAt)).startsWith(month)) continue;
        if (!first.has(r.memberId) || r.createdAt < first.get(r.memberId)!) first.set(r.memberId, r.createdAt);
      }
      let cameBack = 0;
      let amount = 0;
      for (const [memberId, at] of first) {
        const until = addDays(new Date(at), 30).toISOString();
        const paid = db.payments.filter((p) => p.memberId === memberId && p.months != null && p.paidAt >= at && p.paidAt < until);
        if (paid.length) { cameBack++; amount += paid.reduce((n, p) => n + p.amount, 0); }
      }
      const offers = db.payments.filter((p) => p.gymId === gymId && p.comeback && todayKey(new Date(p.paidAt)).startsWith(month)).length;
      return { messaged: first.size, cameBack, amount, offers };
    }),

  // ---------- Not coming lately ----------
  /** Paid-up members (not paused) away for the gym's missing days or more, longest first, like missing_members(). */
  listMissing: (gymId: string) =>
    read((db): MissingMember[] => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      const today = todayKey();
      const dayMs = 86_400_000;
      const daysSince = (at: string) => Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${todayKey(new Date(at))}T12:00:00`).getTime()) / dayMs);
      return db.users
        .filter((u) => u.gymId === gymId && u.role === 'member' && u.membershipEnd && new Date(u.membershipEnd) >= new Date() && !isPaused(u.pausedUntil))
        .map((u) => {
          const lastVisit = db.checkIns.filter((c) => c.memberId === u.id).map((c) => c.at).sort().at(-1) ?? null;
          return { memberId: u.id, lastVisit, days: daysSince(lastVisit ?? u.createdAt) };
        })
        .filter((m) => m.days >= (gym.missingDays ?? 10))
        .sort((a, b) => b.days - a.days || a.memberId.localeCompare(b.memberId));
    }),

  /** Logs one "missing" message for each member; in the app each one is told (they need the app). Returns how many. */
  logMissing: (memberIds: string[], channel: ReminderChannel | 'app', userId: string) =>
    write((db): number => {
      const ids = [...new Set(memberIds)];
      if (ids.length < 1 || ids.length > 200 || !['sms', 'viber', 'app'].includes(channel)) throw new AppError('errors.invalidInput');
      const at = new Date().toISOString();
      const members = ids.map((memberId) => must(db.users.find((u) => u.id === memberId && u.role === 'member')));
      if (channel === 'app' && members.some((m) => !m.appLinked)) throw new AppError('errors.noAppAccount');
      for (const m of members) {
        db.reminders = [...(db.reminders ?? []), { id: id('rm'), memberId: m.id, sentBy: userId, channel, createdAt: at, kind: 'missing' }];
      }
      if (channel === 'app') {
        notify(db, ids, 'missYou', { gym: db.gyms.find((g) => g.id === members[0].gymId)?.name ?? '', path: '/member/today' });
      }
      return ids.length;
    }),

  /** A month's messages to members not coming lately (yyyy-mm), and how many came within 14 days. */
  missingReport: (gymId: string, month: string) =>
    read((db): MissingReport => {
      const members = new Set(db.users.filter((u) => u.gymId === gymId).map((u) => u.id));
      const first = new Map<string, string>();
      for (const r of db.reminders ?? []) {
        if (r.kind !== 'missing' || !members.has(r.memberId) || !todayKey(new Date(r.createdAt)).startsWith(month)) continue;
        if (!first.has(r.memberId) || r.createdAt < first.get(r.memberId)!) first.set(r.memberId, r.createdAt);
      }
      const cameBack = [...first].filter(([memberId, at]) => {
        const until = addDays(new Date(at), 14).toISOString();
        return db.checkIns.some((c) => c.memberId === memberId && c.at > at && c.at < until);
      }).length;
      return { messaged: first.size, cameBack };
    }),

  setMissingDays: (gymId: string, days: number) =>
    write((db): Gym => {
      if (!Number.isInteger(days) || days < 5 || days > 60) throw new AppError('errors.invalidInput');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.missingDays = days;
      return gym;
    }),

  // ---------- Branches ----------
  listBranches: (gymId: string) => read((db): Branch[] => branchesOf(db, gymId)),

  /** A second branch needs the Multi-branch plan. Each branch gets its own check-in code. */
  addBranch: (gymId: string, input: BranchInput) =>
    write((db) => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      if (!input.name.trim()) throw new AppError('errors.required');
      if (gym.plan !== 'multi' && branchesOf(db, gymId).length > 0) throw new AppError('errors.branchesNeedPlan');
      const branch: Branch = {
        id: id('br'), gymId, name: input.name.trim(), address: input.address.trim(), phone: input.phone.trim(),
        createdAt: new Date().toISOString(),
      };
      db.branches = [...(db.branches ?? []), branch];
      checkInCodeOf(db, branch.id);
      return branch;
    }),

  updateBranch: (branchId: string, input: BranchInput) =>
    write((db) => {
      if (!input.name.trim()) throw new AppError('errors.required');
      const branch = must(db.branches?.find((b) => b.id === branchId));
      Object.assign(branch, { name: input.name.trim(), address: input.address.trim(), phone: input.phone.trim() });
      return branch;
    }),

  /** Removes a branch. Its members, staff, visits and payments move to `moveTo`, so nothing is lost. */
  removeBranch: (branchId: string, moveTo: string) =>
    write((db) => {
      const branch = must(db.branches?.find((b) => b.id === branchId));
      if (moveTo === branchId || !branchesOf(db, branch.gymId).some((b) => b.id === moveTo)) throw new AppError('errors.notAllowed');
      for (const x of [...db.users, ...db.payments, ...db.checkIns]) if (x.branchId === branchId) x.branchId = moveTo;
      db.branches = db.branches!.filter((b) => b.id !== branchId);
      delete db.checkInCodes?.[branchId];
      return branchId;
    }),

  /** Moves a member or a front-desk person to another branch. */
  setHomeBranch: (userId: string, branchId: string) =>
    write((db) => {
      const user = must(db.users.find((u) => u.id === userId && u.role !== 'owner'));
      user.branchId = branchFor(db, user.gymId, branchId);
      return user;
    }),

  // ---------- Staff ----------
  listStaff: (gymId: string) =>
    read((db) => db.users.filter((u) => u.gymId === gymId && u.role === 'staff').sort((a, b) => a.name.localeCompare(b.name))),

  /** The owner adds front-desk staff; they join with the gym code and this phone. */
  addStaff: (gymId: string, input: { name: string; phone: string; branchId?: string | null }) =>
    write((db) => {
      if (!input.name.trim() || !input.phone.trim()) throw new AppError('errors.required');
      if (db.users.some((u) => u.gymId === gymId && samePhone(u.phone, input.phone))) throw new AppError('errors.phoneTaken');
      const user: User = {
        id: id('u'), gymId, role: 'staff', name: input.name.trim(), phone: input.phone.trim(),
        createdAt: new Date().toISOString(), membershipEnd: null, planId: null, planDay: 0,
        branchId: branchFor(db, gymId, input.branchId),
      };
      db.users.push(user);
      return user;
    }),

  removeStaff: (staffId: string) =>
    write((db) => {
      must(db.users.find((u) => u.id === staffId && u.role === 'staff'));
      db.users = db.users.filter((u) => u.id !== staffId);
      return staffId;
    }),

  // ---------- Members ----------
  listMembers: (gymId: string) =>
    read((db) =>
      db.users
        .filter((u) => u.gymId === gymId && u.role === 'member')
        .sort((a, b) => a.name.localeCompare(b.name)),
    ),

  /** Everyone in the gym (owner and members), for showing names on posts and comments. */
  listGymUsers: (gymId: string) =>
    read((db) => db.users.filter((u) => u.gymId === gymId).map(({ id, name, role, avatar }): GymPerson => ({
      id, name, role, avatar, photoUrl: avatar?.startsWith('photo:') ? avatar.slice(6) : undefined,
    }))),

  /**
   * Sets a picture: a library face on a color, a new photo, or none (the automatic face). Yourself, the
   * owner, or the front desk for a member. Returns the saved value. (The demo keeps the photo itself.)
   */
  setAvatar: (profileId: string, choice: AvatarChoice, userId: string) =>
    write((db): string | null => {
      const person = must(db.users.find((u) => u.id === profileId));
      const me = must(db.users.find((u) => u.id === userId), 'errors.notAllowed');
      const allowed = me.id === person.id
        || (me.gymId === person.gymId && (me.role === 'owner' || (me.role === 'staff' && person.role === 'member')));
      if (!allowed) throw new AppError('errors.notAllowed');
      let value: string | null = null;
      if (choice?.kind === 'face') {
        if (!isLibraryFace(choice.id) || !colorsFor(choice.id.split('/')[0]).includes(choice.color)) throw new AppError('errors.invalidInput');
        value = faceValue(choice.id, choice.color);
      } else if (choice?.kind === 'photo') {
        if (!choice.photo.startsWith('data:image/')) throw new AppError('errors.photo');
        value = `photo:${choice.photo}`;
      }
      person.avatar = value ?? undefined;
      return value;
    }),

  addMember: (gymId: string, input: { name: string; phone: string; branchId?: string | null; referredBy?: string | null }) =>
    write((db) => {
      if (db.users.some((u) => u.gymId === gymId && samePhone(u.phone, input.phone))) throw new AppError('errors.phoneTaken');
      if (input.referredBy && !db.users.some((u) => u.id === input.referredBy && u.gymId === gymId && u.role === 'member')) {
        throw new AppError('errors.invalidInput');
      }
      const user: User = {
        id: id('u'), gymId, role: 'member', name: input.name.trim(), phone: input.phone.trim(),
        createdAt: new Date().toISOString(), membershipEnd: null, planId: null, planDay: 0,
        branchId: branchFor(db, gymId, input.branchId), referredBy: input.referredBy ?? null,
      };
      referralCodeOf(db, user);
      db.users.push(user);
      leadsJoined(db, [user]);
      return user;
    }),

  /** Adds members from the owner's old list. Phones already in the gym are left as they are. Returns how many were added. */
  importMembers: (gymId: string, members: ImportMember[]) =>
    write((db) => {
      const known = new Set(db.users.filter((u) => u.gymId === gymId).map((u) => phoneKey(u.phone)));
      const now = new Date().toISOString();
      const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();
      const fresh = members.filter((m) => !known.has(phoneKey(m.phone)));
      const added = fresh.map((m): User => ({
        id: id('u'), gymId, role: 'member', name: m.name, phone: m.phone,
        createdAt: m.joined && noon(m.joined) < now ? noon(m.joined) : now,
        membershipEnd: m.ends && noon(m.ends), planId: null, planDay: 0,
      }));
      db.users.push(...added);
      leadsJoined(db, added);
      return fresh.length;
    }),

  updateMember: (memberId: string, patch: Partial<Pick<User, 'name' | 'phone' | 'goal' | 'goalWeightKg' | 'heightCm' | 'birthMonth' | 'birthDay' | 'hideFromLeaderboard'>>) =>
    write((db) => {
      const user = must(db.users.find((u) => u.id === memberId));
      if ('birthMonth' in patch || 'birthDay' in patch) {
        const m = patch.birthMonth ?? null;
        const d = patch.birthDay ?? null;
        if ((m === null) !== (d === null) || (m !== null && (m < 1 || m > 12 || d! < 1 || d! > daysInMonth(m)))) {
          throw new AppError('errors.invalidInput');
        }
      }
      if (patch.phone && db.users.some((u) => u.id !== memberId && u.gymId === user.gymId && samePhone(u.phone, patch.phone!))) {
        throw new AppError('errors.phoneTaken');
      }
      const old = { name: user.name, phone: user.phone };
      Object.assign(user, patch);
      const named = old.name !== user.name;
      const phoned = old.phone !== user.phone;
      if (user.role === 'member' && (named || phoned)) {
        logActivity(db, user.gymId, 'memberEdited', {
          memberId: user.id, flagged: phoned,
          detail: {
            oldName: named ? old.name : undefined, newName: named ? user.name : undefined,
            oldPhone: phoned ? old.phone : undefined, newPhone: phoned ? user.phone : undefined,
          },
        });
      }
      return user;
    }),

  /** Not used by the demo (it has no accounts), kept so both backends match. */
  unlinkApp: (memberId: string) => read((db) => must(db.users.find((u) => u.id === memberId))),

  /** Pauses a paid-up member's membership from today; the days are added to the end date. */
  pauseMembership: (memberId: string, days: number, reason = '') =>
    write((db) => {
      const m = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      if (!Number.isInteger(days) || days < 1 || days > 90 || reason.length > 100) throw new AppError('errors.invalidInput');
      if (isPaused(m.pausedUntil)) throw new AppError('errors.alreadyPaused');
      mustBePaidUp(m);
      const starts = todayKey();
      const ends = todayKey(addDays(new Date(), days - 1));
      db.pauses = [...(db.pauses ?? []), {
        id: id('pz'), memberId, starts, ends, days, reason: reason.trim(), resumedOn: null, createdAt: new Date().toISOString(),
      }];
      m.pausedUntil = ends;
      m.membershipEnd = addDays(new Date(m.membershipEnd!), days).toISOString();
      logActivity(db, m.gymId, 'pause', { memberId, detail: { days, reason: reason.trim(), ends } });
      return m;
    }),

  /** Ends a pause early: today and the rest of the pause come off the end date again. */
  resumeMembership: (memberId: string) =>
    write((db) => {
      const m = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      if (!isPaused(m.pausedUntil)) throw new AppError('errors.notPaused');
      const today = todayKey();
      const unused = Math.round((new Date(m.pausedUntil!).getTime() - new Date(today).getTime()) / 86_400_000) + 1;
      const pause = db.pauses?.find((p) => p.memberId === memberId && !p.resumedOn && p.starts <= today && today <= p.ends);
      if (pause) {
        pause.resumedOn = today;
        logActivity(db, m.gymId, 'resume', { memberId, detail: { days: unused } });
      }
      m.pausedUntil = null;
      m.membershipEnd = addDays(new Date(m.membershipEnd!), -unused).toISOString();
      return m;
    }),

  listPauses: (memberId: string) =>
    read((db) => (db.pauses ?? []).filter((p) => p.memberId === memberId).sort((a, b) => b.starts.localeCompare(a.starts))),

  // ---------- Challenges and badges ----------
  /** The gym's challenges, newest first. Badges reached since are given here. */
  listChallenges: (gymId: string) =>
    write((db): Challenge[] => {
      awardBadges(db, gymId);
      return (db.challenges ?? []).filter((c) => c.gymId === gymId).sort((a, b) => b.starts.localeCompare(a.starts));
    }),

  /** Badges in the gym; a member does not see those of members who keep their name off the leaderboard. */
  listBadges: (gymId: string, userId: string) =>
    write((db): Badge[] => {
      awardBadges(db, gymId);
      const me = db.users.find((u) => u.id === userId);
      const ids = new Set((db.challenges ?? []).filter((c) => c.gymId === gymId).map((c) => c.id));
      return (db.badges ?? []).filter((b) => ids.has(b.challengeId) && (me?.role !== 'member' || b.memberId === me.id
        || !db.users.find((u) => u.id === b.memberId)?.hideFromLeaderboard));
    }),

  /** The owner sets a challenge; members are told. */
  addChallenge: (gymId: string, input: ChallengeInput, userId: string) =>
    write((db): Challenge => {
      must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'owner'), 'errors.notAllowed');
      const title = input.title.trim();
      const span = Math.round((new Date(`${input.ends}T12:00:00`).getTime() - new Date(`${input.starts}T12:00:00`).getTime()) / 86_400_000) + 1;
      if (!title || title.length > 60 || !Number.isInteger(input.goal) || input.goal < 1 || input.goal > 100
        || !input.starts || !input.ends || span < 1 || span > 93 || input.goal > span
        || input.ends < todayKey() || input.starts > todayKey(addDays(new Date(), 365)) || !BADGE_ICONS.includes(input.icon)) {
        throw new AppError('errors.invalidInput');
      }
      const c: Challenge = { id: id('ch'), gymId, title, goal: input.goal, starts: input.starts, ends: input.ends, icon: input.icon, createdAt: new Date().toISOString() };
      db.challenges = [...(db.challenges ?? []), c];
      notify(db, db.users.filter((u) => u.gymId === gymId && u.role === 'member').map((u) => u.id), 'challengeNew', {
        title, goal: c.goal, starts: c.starts, ends: c.ends, path: '/member/today',
      });
      awardBadges(db, gymId);
      return c;
    }),

  /** The owner removes a challenge, with its badges. */
  removeChallenge: (challengeId: string, userId: string) =>
    write((db) => {
      const c = must(db.challenges?.find((x) => x.id === challengeId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === c.gymId && u.role === 'owner'), 'errors.notAllowed');
      db.challenges = db.challenges!.filter((x) => x.id !== challengeId);
      db.badges = (db.badges ?? []).filter((b) => b.challengeId !== challengeId);
      return challengeId;
    }),

  // ---------- How busy is it now ----------
  /**
   * Visits (check-ins and day-pass visits) in the last 90 minutes, and the usual visits per hour of
   * today's weekday over the last four weeks, at a branch (else the person's own). Null for members
   * when the owner turned it off.
   */
  gymBusy: (gymId: string, userId: string, branchId?: string | null) =>
    read((db): BusyNow | null => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId), 'errors.notAllowed');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      const on = gym.showBusy !== false;
      if (!on && me.role === 'member') return null;
      const at = branchId ?? me.branchId ?? null;
      const visits = [...db.checkIns.filter((c) => c.gymId === gymId), ...(db.dayPassVisits ?? []).filter((v) => v.gymId === gymId)]
        .filter((v) => !at || v.branchId === at)
        .map((v) => new Date(v.at));
      const now = new Date();
      const today = todayKey(now);
      const from = addDays(new Date(`${today}T00:00:00`), -28);
      const counts = Array<number>(24).fill(0);
      for (const d of visits) {
        if (d >= from && todayKey(d) < today && d.getDay() === now.getDay()) counts[d.getHours()] += 1;
      }
      return {
        now: visits.filter((d) => d.getTime() > now.getTime() - 90 * 60_000 && d <= now).length,
        hours: counts.map((c) => Math.round((c / 4) * 10) / 10),
        hour: now.getHours(),
        on,
      };
    }),

  /** The owner shows members how busy the gym is, or stops it. */
  setShowBusy: (gymId: string, show: boolean) =>
    write((db) => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      gym.showBusy = show;
      return gym;
    }),

  // ---------- Who did what ----------
  /** A month's log (yyyy-mm), newest first. Only the owner reads it. */
  listActivity: (gymId: string, month: string) =>
    read((db): Activity[] => {
      if (signedIn(db)?.role !== 'owner') return [];
      return (db.activity ?? []).filter((a) => a.gymId === gymId && todayKey(new Date(a.at)).startsWith(month))
        .sort((a, b) => b.at.localeCompare(a.at));
    }),

  // ---------- Discounts ----------
  /** The gym's discounts: all of them for the owner and desk, only those without a code for members. */
  listDiscounts: (gymId: string, userId?: string) =>
    read((db): Discount[] => {
      const me = db.users.find((u) => u.id === userId);
      return (db.discounts ?? []).filter((d) => d.gymId === gymId && (me?.role !== 'member' || !d.code))
        .sort((a, b) => b.ends.localeCompare(a.ends));
    }),

  /** The owner makes a discount or changes one. A code is kept in capitals; two can't share one. */
  saveDiscount: (gymId: string, input: DiscountInput, userId?: string) =>
    write((db): Discount => {
      must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'owner'), 'errors.notAllowed');
      const name = input.name.trim();
      const code = input.code.trim().toUpperCase() || null;
      const span = (new Date(`${input.ends}T12:00:00`).getTime() - new Date(`${input.starts}T12:00:00`).getTime()) / 86_400_000;
      if (input.ends && input.ends < todayKey()) throw new AppError('errors.discountEnded');
      if ((db.discounts ?? []).some((d) => d.gymId === gymId && code && d.code === code && d.id !== input.id)) throw new AppError('errors.discountCodeTaken');
      if (!name || name.length > 40 || (code && !/^[A-Z0-9]{3,16}$/.test(code)) || !input.starts || !input.ends || span < 0 || span > 366
        || !(input.kind === 'percent' ? input.value >= 1 && input.value <= 90 : input.value >= 100 && input.value <= 10_000_000)
        || !Number.isInteger(input.value) || (input.maxUses !== null && !(input.maxUses >= 1 && input.maxUses <= 10_000))) {
        throw new AppError('errors.invalidInput');
      }
      const fields = { name, code, kind: input.kind, value: input.value, starts: input.starts, ends: input.ends, maxUses: input.maxUses };
      if (input.id) return Object.assign(must(db.discounts?.find((d) => d.id === input.id && d.gymId === gymId), 'errors.notAllowed'), fields);
      const d: Discount = { id: id('dc'), gymId, ...fields, stoppedAt: null, createdAt: new Date().toISOString() };
      db.discounts = [...(db.discounts ?? []), d];
      return d;
    }),

  /** The owner stops a discount now, or deletes one never used. */
  stopDiscount: (discountId: string, userId?: string) =>
    write((db): 'deleted' | 'stopped' => {
      const d = must(db.discounts?.find((x) => x.id === discountId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === d.gymId && u.role === 'owner'), 'errors.notAllowed');
      if (discountUses(db, d.id) === 0) {
        db.discounts = db.discounts!.filter((x) => x.id !== d.id);
        return 'deleted';
      }
      const today = todayKey();
      Object.assign(d, { stoppedAt: new Date().toISOString(), ends: d.ends > today ? (d.starts > today ? d.starts : today) : d.ends });
      return 'stopped';
    }),

  /** A member checks a code in the app: the discount, if it can be used today. */
  checkDiscountCode: (gymId: string, code: string) =>
    read((db) => {
      const found = (db.discounts ?? []).find((d) => d.gymId === gymId && d.code === code.trim().toUpperCase());
      const d = usableDiscount(db, must(found, 'errors.discountCode').id, gymId, todayKey());
      return { id: d.id, name: d.name, code: d.code ?? '', kind: d.kind, value: d.value, ends: d.ends };
    }),

  /** For each discount: uses and what it took off. */
  discountStats: (gymId: string) =>
    read((db): DiscountStat[] => (db.discounts ?? []).filter((d) => d.gymId === gymId).map((d) => {
      const paid = db.payments.filter((p) => p.discountId === d.id);
      return { discountId: d.id, uses: paid.length, given: paid.reduce((s, p) => s + (p.discountOff ?? 0), 0) };
    })),

  // ---------- Free guest visits ----------
  /** Guest passes: a member's own, or all of the gym's for the owner and desk; newest first. */
  listGuestPasses: (gymId: string, userId: string) =>
    read((db): GuestPass[] => {
      const me = db.users.find((u) => u.id === userId && u.gymId === gymId);
      return (db.guestPasses ?? []).filter((x) => x.gymId === gymId && (me?.role !== 'member' || x.memberId === userId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }),

  /** The owner sets how many friends each member may bring a month (0 turns it off). */
  setGuestPasses: (gymId: string, perMonth: number, userId: string) =>
    write((db) => {
      const gym = must(db.gyms.find((g) => g.id === gymId));
      must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'owner'), 'errors.notAllowed');
      if (!Number.isInteger(perMonth) || perMonth < 0 || perMonth > 10) throw new AppError('errors.invalidInput');
      gym.guestPasses = perMonth;
      return gym;
    }),

  /** A member invites a friend: a pass for the next 7 days, if they have one left this month. */
  inviteGuest: (gymId: string, input: { name: string; phone: string }, userId: string) =>
    write((db): GuestPass => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'member'), 'errors.notAllowed');
      const gym = must(db.gyms.find((g) => g.id === gymId));
      const perMonth = gym.guestPasses ?? 0;
      if (perMonth === 0) throw new AppError('errors.noGuestPasses');
      mustBePaidUp(me);
      const name = input.name.trim();
      const phone = input.phone.trim();
      if (!name || name.length > 60 || phone.length > 30) throw new AppError('errors.invalidInput');
      if (!isMyanmarMobile(phone)) throw new AppError('errors.phoneInvalid');
      if (db.users.some((u) => u.gymId === gymId && u.role === 'member' && samePhone(u.phone, phone))) throw new AppError('errors.guestIsMember');
      const passes = db.guestPasses ?? [];
      if (passes.some((x) => x.gymId === gymId && x.usedAt && samePhone(x.phone, phone))) throw new AppError('errors.guestCameBefore');
      if (guestPassesTaken(passes, userId) >= perMonth) throw new AppError('errors.noGuestPassesLeft');
      const x: GuestPass = {
        id: id('gp'), gymId, memberId: userId, name, phone, expiresOn: todayKey(addDays(new Date(), 6)),
        usedAt: null, usedBy: null, branchId: null, leadId: null, createdAt: new Date().toISOString(),
      };
      db.guestPasses = [...passes, x];
      return x;
    }),

  /** A member takes back an invitation the friend has not used. */
  cancelGuest: (passId: string, userId: string) =>
    write((db) => {
      must((db.guestPasses ?? []).find((x) => x.id === passId && x.memberId === userId && !x.usedAt), 'errors.notAllowed');
      db.guestPasses = db.guestPasses!.filter((x) => x.id !== passId);
      return passId;
    }),

  /** The desk lets the friend in: the pass is used, the member told, and the friend saved as an enquiry. */
  useGuest: (passId: string, userId: string, branchId?: string | null) =>
    write((db): GuestPass => {
      const x = must((db.guestPasses ?? []).find((p) => p.id === passId), 'errors.notAllowed');
      const me = must(db.users.find((u) => u.id === userId && u.gymId === x.gymId && u.role !== 'member'), 'errors.notAllowed');
      if (x.usedAt) throw new AppError('errors.guestPassUsed');
      if (x.expiresOn < todayKey()) throw new AppError('errors.guestPassExpired');
      const host = db.users.find((u) => u.id === x.memberId);
      const b = branchFor(db, x.gymId, branchId, me.role === 'staff' ? me.branchId : host?.branchId);
      let lead = (db.leads ?? []).filter((l) => l.gymId === x.gymId && samePhone(l.phone, x.phone) && (l.status === 'new' || l.status === 'contacted'))
        .sort((a, c) => c.createdAt.localeCompare(a.createdAt))[0];
      if (lead) lead.guestOf = lead.guestOf ?? x.memberId;
      else {
        lead = {
          id: id('ld'), gymId: x.gymId, branchId: b, name: x.name, phone: x.phone, source: 'friend', note: '',
          followUp: todayKey(addDays(new Date(), 1)), status: 'new', memberId: null, contactedAt: null, closedAt: null,
          createdBy: userId, createdAt: new Date().toISOString(), guestOf: x.memberId,
        };
        db.leads = [...(db.leads ?? []), lead];
      }
      Object.assign(x, { usedAt: new Date().toISOString(), usedBy: userId, branchId: b, leadId: lead.id });
      logActivity(db, x.gymId, 'guestIn', { branchId: b, memberId: x.memberId, at: x.usedAt!, detail: { guest: x.name, phone: x.phone } });
      notify(db, [x.memberId], 'guestCame', { name: x.name, path: '/member/today' });
      return x;
    }),

  // ---------- Member feedback ----------
  /** A member's own feedback, newest first. */
  myFeedback: (userId: string) =>
    read((db): Feedback[] => (db.feedback ?? []).filter((f) => f.memberId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => ({ ...f, memberName: null }))),

  /** The owner's feedback, newest first: who sent it only when they gave their name. */
  gymFeedback: (gymId: string, userId: string) =>
    read((db): Feedback[] => {
      must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'owner'), 'errors.notAllowed');
      return (db.feedback ?? []).filter((f) => f.gymId === gymId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((f) => ({
          ...f, memberId: f.anonymous ? null : f.memberId,
          memberName: f.anonymous ? null : db.users.find((u) => u.id === f.memberId)?.name ?? null,
        }));
    }),

  /** A member sends feedback (at most 5 a day). The owner is told. */
  sendFeedback: (input: FeedbackInput, userId: string) =>
    write((db): Feedback => {
      const me = must(db.users.find((u) => u.id === userId && u.role === 'member'), 'errors.notAllowed');
      const text = input.text.trim();
      if (!['suggestion', 'complaint', 'praise'].includes(input.kind) || text.length > 500
        || (input.rating !== null && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5))
        || (input.rating === null && !text)) {
        throw new AppError('errors.invalidInput');
      }
      const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
      if ((db.feedback ?? []).filter((f) => f.memberId === me.id && f.createdAt > dayAgo).length >= 5) {
        throw new AppError('errors.tooMuchFeedback');
      }
      const f: StoredFeedback = {
        id: id('fb'), gymId: me.gymId!, memberId: me.id, kind: input.kind, rating: input.rating, text, anonymous: input.anonymous,
        reply: null, repliedAt: null, createdAt: new Date().toISOString(),
      };
      db.feedback = [...(db.feedback ?? []), f];
      notify(db, db.users.filter((u) => u.gymId === me.gymId && u.role === 'owner').map((u) => u.id), 'feedbackNew', {
        kind: f.kind, rating: f.rating, name: f.anonymous ? '' : me.name, path: '/owner/dashboard/feedback',
      });
      return { ...f, memberName: null };
    }),

  /** The owner answers feedback (or changes the answer). The member is told. */
  replyFeedback: (feedbackId: string, reply: string, userId: string) =>
    write((db) => {
      const f = must(db.feedback?.find((x) => x.id === feedbackId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === f.gymId && u.role === 'owner'), 'errors.notAllowed');
      const text = reply.trim();
      if (!text || text.length > 500) throw new AppError('errors.invalidInput');
      Object.assign(f, { reply: text, repliedAt: new Date().toISOString() });
      notify(db, [f.memberId], 'feedbackReply', { path: '/member/me/feedback' });
      return f.id;
    }),

  // ---------- Leads and enquiries ----------
  /** People who asked about the gym: the owner's and front desk's only. */
  listLeads: (gymId: string) =>
    read((db): Lead[] => (db.leads ?? []).filter((l) => l.gymId === gymId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  /** The owner or desk adds a lead (no id) or changes one. A member's phone is refused. */
  saveLead: (gymId: string, input: LeadInput, userId: string) =>
    write((db): Lead => {
      const me = must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role !== 'member'), 'errors.notAllowed');
      const name = input.name.trim();
      const phone = input.phone.trim();
      const note = input.note.trim();
      if (!name || name.length > 80 || phone.length > 30 || note.length > 200 || !LEAD_SOURCES.includes(input.source)
        || (input.followUp && (input.followUp < todayKey(addDays(new Date(), -365)) || input.followUp > todayKey(addDays(new Date(), 365))))) {
        throw new AppError('errors.invalidInput');
      }
      if (phoneKey(phone) && db.users.some((u) => u.gymId === gymId && u.role === 'member' && samePhone(u.phone, phone))) {
        throw new AppError('errors.leadIsMember');
      }
      const fields = { name, phone, source: input.source, note, followUp: input.followUp || null };
      if (input.id) {
        const l = must(db.leads?.find((x) => x.id === input.id && x.gymId === gymId), 'errors.notAllowed');
        return Object.assign(l, fields, { branchId: branchFor(db, gymId, input.branchId, l.branchId) });
      }
      const l: Lead = {
        id: id('ld'), gymId, branchId: branchFor(db, gymId, input.branchId, me.role === 'staff' ? me.branchId : null), ...fields,
        status: 'new', memberId: null, contactedAt: null, closedAt: null, createdBy: userId, createdAt: new Date().toISOString(),
      };
      db.leads = [...(db.leads ?? []), l];
      return l;
    }),

  /** Contacted (with the next day to follow up), not interested, or back to new. */
  setLeadStatus: (leadId: string, status: Exclude<LeadStatus, 'joined'>, followUp: string | null, userId: string) =>
    write((db): Lead => {
      const l = must(db.leads?.find((x) => x.id === leadId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === l.gymId && u.role !== 'member'), 'errors.notAllowed');
      if (!['new', 'contacted', 'lost'].includes(status) || l.status === 'joined') throw new AppError('errors.invalidInput');
      return Object.assign(l, {
        status,
        followUp: status === 'lost' ? null : followUp,
        contactedAt: status === 'contacted' ? new Date().toISOString() : l.contactedAt,
        closedAt: status === 'lost' ? new Date().toISOString() : null,
      });
    }),

  removeLead: (leadId: string, userId: string) =>
    write((db) => {
      const l = must(db.leads?.find((x) => x.id === leadId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === l.gymId && u.role !== 'member'), 'errors.notAllowed');
      db.leads = db.leads!.filter((x) => x.id !== leadId);
      return leadId;
    }),

  // ---------- Closed days ----------
  /**
   * The gym's closed days, newest first. Closures whose first day has come get their days added here
   * (the database does it every hour). A member sees only the days they got.
   */
  listClosures: (gymId: string, userId?: string | null) =>
    write((db): GymClosure[] => {
      const today = todayKey();
      for (const c of db.closures ?? []) if (c.gymId === gymId && c.starts <= today) applyClosure(db, c);
      const me = db.users.find((u) => u.id === userId);
      return (db.closures ?? []).filter((c) => c.gymId === gymId)
        .map((c) => (me?.role === 'member' ? { ...c, extensions: c.extensions.filter((e) => e.memberId === me.id) } : c))
        .sort((a, b) => b.starts.localeCompare(a.starts));
    }),

  /** The owner marks days the gym is closed and tells everyone. */
  addClosure: (gymId: string, input: { starts: string; ends: string; kind: ClosureKind; reason: string; extend: boolean }, userId: string) =>
    write((db): GymClosure => {
      must(db.users.find((u) => u.id === userId && u.gymId === gymId && u.role === 'owner'), 'errors.notAllowed');
      const today = todayKey();
      const reason = input.reason.trim();
      const span = eachDay(input.starts, input.ends).length;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.starts) || !/^\d{4}-\d{2}-\d{2}$/.test(input.ends) || input.ends < input.starts
        || span > 31 || input.starts < todayKey(addDays(new Date(), -60)) || input.starts > todayKey(addDays(new Date(), 365))
        || !['holiday', 'power', 'repairs', 'other'].includes(input.kind) || reason.length > 100) {
        throw new AppError('errors.invalidInput');
      }
      if ((db.closures ?? []).some((c) => c.gymId === gymId && c.starts <= input.ends && c.ends >= input.starts)) {
        throw new AppError('errors.closureOverlap');
      }
      const c: GymClosure = {
        id: id('cl'), gymId, starts: input.starts, ends: input.ends, kind: input.kind, reason, extend: input.extend,
        appliedAt: null, createdAt: new Date().toISOString(), extensions: [],
      };
      db.closures = [...(db.closures ?? []), c];
      const data = { starts: c.starts, ends: c.ends, kind: c.kind, reason, extend: c.extend };
      const inGym = db.users.filter((u) => u.gymId === gymId);
      notify(db, inGym.filter((u) => u.role === 'member').map((u) => u.id), 'gymClosed', { ...data, path: '/member/today' });
      notify(db, inGym.filter((u) => u.role === 'staff').map((u) => u.id), 'gymClosed', { ...data, path: '/owner/dashboard/closures' });
      if (c.starts <= today) applyClosure(db, c);
      return c;
    }),

  /** The owner removes closed days: the days they gave are taken back. */
  removeClosure: (closureId: string, userId: string) =>
    write((db) => {
      const c = must(db.closures?.find((x) => x.id === closureId), 'errors.notAllowed');
      must(db.users.find((u) => u.id === userId && u.gymId === c.gymId && u.role === 'owner'), 'errors.notAllowed');
      for (const e of c.extensions) {
        const m = db.users.find((u) => u.id === e.memberId);
        if (m?.membershipEnd) m.membershipEnd = addDays(new Date(m.membershipEnd), -e.days).toISOString();
      }
      db.closures = db.closures!.filter((x) => x.id !== closureId);
      return closureId;
    }),

  /** Gives a member who uses the app a one-time 8-digit code to log in with; they must then choose a new password. */
  /** The owner resets a front-desk staff member's password to a one-time code. */
  resetStaffPassword: (staffId: string) =>
    write((db) => {
      const staff = must(db.users.find((u) => u.id === staffId && u.role === 'staff'));
      staff.mustChangePassword = true;
      logActivity(db, staff.gymId, 'passwordReset', { memberId: staff.id, detail: { role: 'staff' } });
      return String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
    }),

  resetMemberPassword: (memberId: string) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId));
      if (member.role !== 'member') throw new AppError('errors.notAllowed');
      if (!member.appLinked) throw new AppError('errors.noAppAccount');
      member.mustChangePassword = true;
      logActivity(db, member.gymId, 'passwordReset', { memberId: member.id, detail: { role: 'member' } });
      return String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
    }),

  /** Sets the signed-in person's new password (the demo keeps no passwords) and clears a front-desk reset. */
  changePassword: (userId: string, password: string) =>
    write((db) => {
      if (password.length < 8) throw new AppError('errors.weakPassword');
      const user = must(db.users.find((u) => u.id === userId));
      delete user.mustChangePassword;
      return user;
    }),

  removeMember: (memberId: string) =>
    write((db) => {
      const gone = db.users.find((u) => u.id === memberId);
      if (gone?.role === 'member') {
        const paid = db.payments.filter((p) => p.memberId === memberId);
        logActivity(db, gone.gymId, 'memberRemoved', {
          memberName: gone.name, amount: paid.reduce((t, p) => t + p.amount, 0),
          detail: { phone: gone.phone, payments: paid.length, ends: gone.membershipEnd },
        });
      }
      db.users = db.users.filter((u) => u.id !== memberId);
      db.users.forEach((u) => { if (u.referredBy === memberId) u.referredBy = null; });
      // Like the database: payments and visits stay in the gym's totals, without the person.
      db.payments.forEach((p) => { if (p.memberId === memberId) p.memberId = null; });
      db.checkIns.forEach((c) => { if (c.memberId === memberId) c.memberId = null; });
      db.classBookings = db.classBookings?.filter((b) => b.memberId !== memberId);
      db.renewalRequests = db.renewalRequests?.filter((r) => r.memberId !== memberId);
      return memberId;
    }),

  /** Records a payment and extends membership from today or from the current end date, whichever is later. */
  renewMembership: (memberId: string, input: {
    months: number; amount: number; method: PaymentMethod; proof?: string; transactionNo?: string;
    /** The front desk confirmed that this transaction number was used before. */
    allowRepeat?: boolean;
    /** Where it was paid; default: the member's home branch. */
    branchId?: string | null;
    /** The membership type; null/missing: the standard prices. */
    typeId?: string | null;
    /** A lapsed member comes back with the comeback offer (free days are added here). */
    comeback?: boolean;
    /** Left to pay later (paying in parts): the gym must allow it, and `amount` is what was paid now. */
    owed?: number;
    /** A discount (not with the comeback offer), and what it took off the price. */
    discountId?: string | null;
    discountOff?: number;
  } & DeskOptions) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId));
      // Saved offline and sent again: it was recorded the first time.
      if (input.requestId && db.payments.some((p) => p.requestId === input.requestId)) return member;
      const when = deskTime(input.at);
      const owed = input.owed ?? 0;
      if (!Number.isInteger(owed) || owed < 0 || owed > 100_000_000) throw new AppError('errors.invalidInput');
      if (owed > 0) {
        if (!db.gyms.find((g) => g.id === member.gymId)?.allowOwing) throw new AppError('errors.owingOff');
        if (input.amount < 1) throw new AppError('errors.invalidInput');
      }
      // A type of this gym; one taken off since is still accepted (it may have been sold offline).
      if (input.typeId && !db.membershipTypes?.some((k) => k.id === input.typeId && k.gymId === member.gymId)) {
        throw new AppError('errors.invalidInput');
      }
      let bonus = 0;
      if (input.comeback) {
        const offer = db.gyms.find((g) => g.id === member.gymId)?.comeback;
        if (!offer || todayKey(when) > offer.until) throw new AppError('errors.offerEnded');
        if (!member.membershipEnd || new Date(member.membershipEnd) >= when) throw new AppError('errors.offerNotLapsed');
        if (offer.kind === 'days') bonus = offer.value;
      }
      const discountOff = input.discountOff ?? 0;
      if (!Number.isInteger(discountOff) || discountOff < 0 || (input.discountId ? discountOff < 1 : discountOff > 0)) throw new AppError('errors.invalidInput');
      if (input.discountId) {
        if (input.comeback) throw new AppError('errors.oneDiscount');
        usableDiscount(db, input.discountId, member.gymId, todayKey(when));
      }
      const transactionNo = input.method === 'cash' ? undefined
        : checkTransactionNo(db, member.gymId, input.method, input.transactionNo, input.allowRepeat);
      const current = member.membershipEnd ? new Date(member.membershipEnd) : new Date(0);
      const from = current > when ? current : when;
      member.membershipEnd = addDays(addMonths(from, input.months), bonus).toISOString();
      addPayment(db, {
        id: id('p'), gymId: member.gymId, memberId, amount: input.amount, method: input.method,
        months: input.months, paidAt: when.toISOString(), proof: input.proof, transactionNo,
        branchId: branchFor(db, member.gymId, input.branchId, member.branchId), requestId: input.requestId,
        typeId: input.typeId ?? null, comeback: !!input.comeback, owed, discountId: input.discountId ?? null, discountOff,
      });
      afterMembershipPayment(db, member);
      notify(db, [member.id], 'renewed', { date: todayKey(new Date(member.membershipEnd)), owed, path: '/member/me' });
      return member;
    }),

  // ---------- Renewing in the app ----------
  /** Where the gym's members pay: the gym's wallet accounts. */
  listGymPayTo: (gymId: string) =>
    read((db): PayTo[] => (db.gymPayTo ?? []).filter((a) => a.gymId === gymId).map(({ gymId: _g, ...a }) => a)),

  /** The owner replaces the gym's wallet accounts (one per wallet; cash is never one). */
  setGymPayTo: (gymId: string, accounts: PayTo[]) =>
    write((db) => {
      const clean = accounts.filter((a) => a.method !== 'cash')
        .map((a) => ({ gymId, method: a.method, accountName: a.accountName.trim(), accountNo: a.accountNo.trim() }));
      if (clean.some((a) => !a.accountName || a.accountNo.length < 3)) throw new AppError('errors.required');
      db.gymPayTo = [...(db.gymPayTo ?? []).filter((a) => a.gymId !== gymId), ...clean];
      return clean.map(({ gymId: _g, ...a }) => a);
    }),

  /** A member's own requests, or (memberId left out, for the front desk) the whole gym's. Newest first. */
  listRenewalRequests: (gymId: string, memberId?: string) =>
    read((db) => (db.renewalRequests ?? [])
      .filter((r) => r.gymId === gymId && (!memberId || r.memberId === memberId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  /** A member sends a renewal paid by wallet: the gym's price for the months, a screenshot and the number. */
  requestRenewal: (memberId: string, input: { months: number; method: PaymentMethod; proof?: string; transactionNo: string; typeId?: string | null; discountCode?: string }) =>
    write((db): RenewalRequest => {
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      const gym = must(db.gyms.find((g) => g.id === member.gymId));
      const price = typePrice(db, gym.id, input.typeId, input.months);
      if (!price || !(db.gymPayTo ?? []).some((a) => a.gymId === gym.id && a.method === input.method)) throw new AppError('errors.invalidInput');
      const discount = renewalDiscount(db, gym.id, price, input.discountCode);
      const discountOff = discount ? Math.min(discountTakesOff(discount, price), price - 1) : 0;
      if (!input.proof) throw new AppError('errors.proofRequired');
      const no = checkTransactionNo(db, gym.id, input.method, input.transactionNo);
      if (!no) throw new AppError('errors.transactionNo');
      const all = db.renewalRequests ?? [];
      if (all.some((r) => r.gymId === gym.id && r.method === input.method && r.transactionNo === no && ['pending', 'approved'].includes(r.status))) {
        throw new AppError('errors.transactionUsed');
      }
      if (all.some((r) => r.memberId === memberId && r.status === 'pending')) throw new AppError('errors.renewalPending');
      const request: RenewalRequest = {
        id: id('rr'), gymId: gym.id, memberId, months: input.months, amount: price - discountOff, method: input.method,
        transactionNo: no, proof: input.proof, status: 'pending', createdAt: new Date().toISOString(), typeId: input.typeId ?? null,
        discountId: discount?.id ?? null, discountOff,
      };
      db.renewalRequests = [...all, request];
      return request;
    }),

  /** The member takes back a request nobody has looked at yet. */
  cancelRenewal: (requestId: string) =>
    write((db) => {
      const r = must(db.renewalRequests?.find((x) => x.id === requestId && x.status === 'pending'), 'errors.notAllowed');
      Object.assign(r, { status: 'cancelled', decidedAt: new Date().toISOString() });
      return requestId;
    }),

  /** The front desk confirms: like renewing at the counter, with the member's screenshot and number. */
  approveRenewal: (requestId: string, branchId?: string | null) =>
    write((db) => {
      const r = must(db.renewalRequests?.find((x) => x.id === requestId));
      if (r.status !== 'pending') throw new AppError('errors.renewalDecided');
      const member = must(db.users.find((u) => u.id === r.memberId));
      checkTransactionNo(db, r.gymId, r.method, r.transactionNo);
      const current = member.membershipEnd ? new Date(member.membershipEnd) : new Date(0);
      member.membershipEnd = addMonths(current > new Date() ? current : new Date(), r.months).toISOString();
      addPayment(db, {
        id: id('p'), gymId: r.gymId, memberId: member.id, amount: r.amount, method: r.method, months: r.months,
        paidAt: new Date().toISOString(), proof: r.proof, transactionNo: r.transactionNo,
        branchId: branchFor(db, r.gymId, branchId, member.branchId), typeId: r.typeId ?? null,
        discountId: r.discountId ?? null, discountOff: r.discountOff ?? 0,
      });
      afterMembershipPayment(db, member);
      Object.assign(r, { status: 'approved', decidedAt: new Date().toISOString() });
      return member;
    }),

  // ---------- Membership types ----------
  listMembershipTypes: (gymId: string) =>
    read((db): MembershipType[] => (db.membershipTypes ?? []).filter((k) => k.gymId === gymId)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.createdAt.localeCompare(b.createdAt))),

  saveMembershipType: (gymId: string, input: MembershipTypeInput, typeId?: string) =>
    write((db): MembershipType => {
      const clean = cleanType(db, gymId, input, typeId);
      if (typeId) {
        const k = must(db.membershipTypes?.find((x) => x.id === typeId && x.gymId === gymId));
        return Object.assign(k, clean, input.active === undefined ? {} : { active: input.active });
      }
      const k: MembershipType = { id: id('mt'), gymId, ...clean, active: true, createdAt: new Date().toISOString() };
      db.membershipTypes = [...(db.membershipTypes ?? []), k];
      return k;
    }),

  /** Deletes a type nobody paid for yet; otherwise takes it off so old payments keep it. */
  removeMembershipType: (typeId: string) =>
    write((db): 'deleted' | 'archived' => {
      const k = must(db.membershipTypes?.find((x) => x.id === typeId));
      if (db.payments.some((p) => p.typeId === typeId) || db.renewalRequests?.some((r) => r.typeId === typeId)) {
        k.active = false;
        return 'archived';
      }
      db.membershipTypes = db.membershipTypes!.filter((x) => x.id !== typeId);
      return 'deleted';
    }),

  membershipTypeReport: (gymId: string, month: string, branchId?: string | null) =>
    read((db): TypeReportRow[] => {
      const rows = new Map<string, TypeReportRow & { who: Set<string> }>();
      for (const p of db.payments) {
        if (p.gymId !== gymId || p.months == null || !todayKey(new Date(p.paidAt)).startsWith(month)) continue;
        if (branchId && p.branchId !== branchId) continue;
        const key = p.typeId ?? '';
        const row = rows.get(key) ?? {
          typeId: p.typeId ?? null, name: p.typeId ? db.membershipTypes?.find((k) => k.id === p.typeId)?.name ?? null : null,
          payments: 0, members: 0, amount: 0, who: new Set<string>(),
        };
        row.payments++; row.amount += p.amount;
        if (p.memberId) row.who.add(p.memberId);
        rows.set(key, row);
      }
      return [...rows.values()].map(({ who, ...r }) => ({ ...r, members: who.size }))
        .sort((a, b) => b.amount - a.amount || (a.name ?? '').localeCompare(b.name ?? ''));
    }),

  // ---------- Bring a friend ----------
  /**
   * The front desk sets (or clears) who brought a member: only before the member's first membership
   * payment or within 7 days of it, and never once a reward was given. Set after that first payment,
   * the reward is given right away.
   */
  setReferrer: (memberId: string, referrerId: string | null) =>
    write((db) => {
      const friend = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      if (db.referralRewards?.some((r) => r.friendId === friend.id)) throw new AppError('errors.referralLocked');
      const paid = membershipPayments(db, friend.id);
      if (paid.length > 1 || (paid.length === 1 && Date.now() - new Date(paid[0].paidAt).getTime() > 7 * 86_400_000)) {
        throw new AppError('errors.referralTooLate');
      }
      if (referrerId && (referrerId === friend.id
        || !db.users.some((u) => u.id === referrerId && u.gymId === friend.gymId && u.role === 'member'))) {
        throw new AppError('errors.invalidInput');
      }
      friend.referredBy = referrerId;
      if (paid.length === 1 && referrerId) grantReferral(db, friend, paid[0].id);
      return friend;
    }),

  myReferrals: (userId: string) =>
    write((db): MyReferrals => {
      const me = must(db.users.find((u) => u.id === userId && u.role === 'member'));
      const gym = must(db.gyms.find((g) => g.id === me.gymId));
      const rewards = db.referralRewards ?? [];
      return {
        code: referralCodeOf(db, me), joinCode: gym.joinCode, days: gym.referralDays ?? 0,
        friends: db.users.filter((u) => u.referredBy === me.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((f) => ({ name: f.name, joinedAt: f.createdAt, days: rewards.find((r) => r.friendId === f.id)?.days ?? null })),
        earned: rewards.filter((r) => r.referrerId === me.id).reduce((t, r) => t + r.days, 0),
      };
    }),

  referralReport: (gymId: string, month: string) =>
    read((db): ReferralReport => {
      const inMonth = (at: string) => todayKey(new Date(at)).startsWith(month);
      const friends = db.users.filter((u) => u.gymId === gymId && u.referredBy && inMonth(u.createdAt));
      const rewards = (db.referralRewards ?? []).filter((r) => r.gymId === gymId && inMonth(r.createdAt));
      const count = new Map<string, number>();
      friends.forEach((f) => count.set(f.referredBy!, (count.get(f.referredBy!) ?? 0) + 1));
      const top = [...count].flatMap(([memberId, n]) => {
        const r = db.users.find((u) => u.id === memberId);
        return r ? [{ memberId, name: r.name, friends: n }] : [];
      }).sort((a, b) => b.friends - a.friends || a.name.localeCompare(b.name)).slice(0, 5);
      return { joined: friends.length, rewards: rewards.length, days: rewards.reduce((t, r) => t + r.days, 0), top };
    }),

  /** The front desk turns a request down; the member sees the reason. */
  rejectRenewal: (requestId: string, reason: string) =>
    write((db) => {
      const r = must(db.renewalRequests?.find((x) => x.id === requestId));
      if (r.status !== 'pending') throw new AppError('errors.renewalDecided');
      if (!reason.trim() || reason.trim().length > 200) throw new AppError('errors.required');
      Object.assign(r, { status: 'rejected', note: reason.trim(), decidedAt: new Date().toISOString() });
      notify(db, [r.memberId], 'renewalRejected', { reason: reason.trim(), path: '/member/me' });
      return requestId;
    }),

  listPayments: (gymId: string, memberId?: string) =>
    read((db) =>
      db.payments
        .filter((p) => p.gymId === gymId && (!memberId || p.memberId === memberId))
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    ),

  /** Adds the payment screenshot (a data: URL), or removes it with null. Staff may only add a missing one. */
  setPaymentProof: (paymentId: string, photo: string | null) =>
    write((db) => {
      const payment = must(db.payments.find((p) => p.id === paymentId));
      payment.proof = photo ?? undefined;
      return paymentId;
    }),

  /** Payments of one wallet that already carry this transaction number. */
  listPaymentsByNumber: (gymId: string, method: PaymentMethod, transactionNo: string) =>
    read((db) => db.payments.filter((p) => p.gymId === gymId && p.method === method && p.transactionNo === cleanTransactionNo(transactionNo))),

  /** Adds the transaction number, or clears it with null. Staff may only add a missing one. */
  setTransactionNo: (paymentId: string, transactionNo: string | null, allowRepeat = false) =>
    write((db) => {
      const payment = must(db.payments.find((p) => p.id === paymentId));
      payment.transactionNo = checkTransactionNo(db, payment.gymId, payment.method, transactionNo, allowRepeat, paymentId);
      return paymentId;
    }),

  /** A link that shows the screenshot of a payment. */
  proofUrl: (proof: string): Promise<string> => Promise.resolve(proof),

  // ---------- Exercises & plans ----------
  listExercises: (gymId: string) =>
    read((db) => db.exercises.filter((e) => e.gymId === gymId).sort((a, b) => a.name.localeCompare(b.name))),

  saveExercise: (exercise: Omit<Exercise, 'id'> & { id?: string }) =>
    write((db) => {
      if (exercise.id) return Object.assign(must(db.exercises.find((e) => e.id === exercise.id)), exercise);
      const created = { ...exercise, id: id('ex') } as Exercise;
      db.exercises.push(created);
      return created;
    }),

  deleteExercise: (exerciseId: string) =>
    write((db) => {
      if (db.plans.some((p) => p.days.some((d) => d.items.some((i) => i.exerciseId === exerciseId)))) {
        throw new AppError('errors.exerciseInUse');
      }
      db.exercises = db.exercises.filter((e) => e.id !== exerciseId);
      return exerciseId;
    }),

  listPlans: (gymId: string) => read((db) => db.plans.filter((p) => p.gymId === gymId)),

  getPlan: (planId: string) => read((db) => db.plans.find((p) => p.id === planId) ?? null),

  savePlan: (plan: Omit<WorkoutPlan, 'id'> & { id?: string }) =>
    write((db) => {
      if (plan.id) return Object.assign(must(db.plans.find((p) => p.id === plan.id)), plan);
      const created = { ...plan, id: id('plan') } as WorkoutPlan;
      db.plans.push(created);
      return created;
    }),

  deletePlan: (planId: string) =>
    write((db) => {
      db.plans = db.plans.filter((p) => p.id !== planId);
      db.users.forEach((u) => {
        if (u.planId === planId) u.planId = null;
      });
      return planId;
    }),

  assignPlan: (memberId: string, planId: string | null) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId));
      member.planId = planId;
      member.planDay = 0;
      return member;
    }),

  // ---------- Workouts ----------
  /** Paid-up members only. Logs the workout with the kg lifted per exercise (only exercises done), and moves to the next plan day. */
  finishWorkout: (memberId: string, completed: string[], weights: Record<string, number> = {}) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId));
      if (Object.entries(weights).some(([ex, kg]) => !completed.includes(ex) || !(kg >= 0.5 && kg <= 500))) {
        throw new AppError('errors.invalidInput');
      }
      mustBePaidUp(member);
      const plan = must(db.plans.find((p) => p.id === member.planId), 'errors.noPlan');
      const dayIndex = (member.planDay ?? 0) % plan.days.length;
      db.workoutLogs.push({ id: id('w'), memberId, planId: plan.id, dayIndex, completed, weights, doneAt: new Date().toISOString() });
      member.planDay = (dayIndex + 1) % plan.days.length;
      return member;
    }),

  listWorkoutLogs: (memberId: string) =>
    read((db) => db.workoutLogs.filter((w) => w.memberId === memberId).sort((a, b) => b.doneAt.localeCompare(a.doneAt))),

  // ---------- Check-ins ----------
  /**
   * The member checks in with the code from a branch's QR (or typed by hand), from this phone: the visit
   * counts at that branch. A phone the account had not used in 30 days, while it used another, is marked
   * and the owner and desk are told, like check_in() on the server.
   */
  checkIn: (memberId: string, code: string, device?: string | null) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId));
      mustBePaidUp(member);
      const branch = branchForCode(db, member.gymId, code);
      const ci = recordCheckIn(db, member, branch.id);
      const d = device && device.length >= 8 && device.length <= 64 ? device : null;
      const recent = db.checkIns.filter((c) => c.memberId === member.id && c.id !== ci.id
        && Date.parse(c.at) > Date.now() - 30 * 86_400_000 && c.deviceId);
      ci.deviceId = d;
      ci.newPhone = !!d && !db.knownPhones?.some((k) => k.memberId === member.id && k.deviceId === d)
        && recent.some((c) => c.deviceId !== d) && !recent.some((c) => c.deviceId === d);
      if (ci.newPhone) {
        notify(db, db.users.filter((u) => u.gymId === member.gymId
          && (u.role === 'owner' || (u.role === 'staff' && (!u.branchId || u.branchId === branch.id)))).map((u) => u.id),
        'sharedPhone', { name: member.name, path: '/owner/dashboard/sharing' });
      }
      return ci;
    }),

  /** The desk screen's changing code for a branch (default: the first), and how long it lasts. */
  getLiveCheckIn: (gymId: string, branchId?: string | null) =>
    write((db): LiveCheckIn => {
      const b = branchFor(db, gymId, branchId)!;
      return {
        code: liveCodeOf(db, b, liveWindow()),
        secondsLeft: LIVE_SECONDS - (Math.floor(Date.now() / 1000) % LIVE_SECONDS),
        liveOnly: !!db.checkInLiveOnly?.[b],
      };
    }),

  /** The owner turns a branch's printed QR off (only the changing one works) or back on. */
  setCheckInLiveOnly: (gymId: string, branchId: string | null, liveOnly: boolean) =>
    write((db) => {
      if (signedIn(db)?.role !== 'owner') throw new AppError('errors.notAllowed');
      const b = branchFor(db, gymId, branchId)!;
      db.checkInLiveOnly = { ...db.checkInLiveOnly, [b]: liveOnly };
      return liveOnly;
    }),

  /** Accounts that checked in from 2 or more phones in 30 days, one not yet said to be fine, like shared_accounts(). */
  listSharedAccounts: (gymId: string) =>
    read((db): SharedAccount[] => {
      const since = Date.now() - 30 * 86_400_000;
      const by = new Map<string, CheckIn[]>();
      for (const c of db.checkIns) {
        if (c.gymId !== gymId || !c.memberId || !c.deviceId || Date.parse(c.at) <= since) continue;
        by.set(c.memberId, [...(by.get(c.memberId) ?? []), c]);
      }
      return [...by.entries()].flatMap(([memberId, list]): SharedAccount[] => {
        const phones = new Set(list.map((c) => c.deviceId!));
        const unknown = [...phones].some((d) => !db.knownPhones?.some((k) => k.memberId === memberId && k.deviceId === d));
        if (phones.size < 2 || !unknown) return [];
        const last = list.filter((c) => c.newPhone).sort((a, b) => b.at.localeCompare(a.at))[0];
        return [{ memberId, phones: phones.size, lastNew: last?.at ?? null, lastBranch: last?.branchId ?? null }];
      }).sort((a, b) => (b.lastNew ?? '').localeCompare(a.lastNew ?? ''));
    }),

  /** The desk asked and it is fine: the phones this member used in the last 30 days are remembered. */
  phonesAreFine: (memberId: string) =>
    write((db) => {
      const member = must(db.users.find((u) => u.id === memberId && u.role === 'member'));
      const since = Date.now() - 30 * 86_400_000;
      const known = (db.knownPhones ??= []);
      let n = 0;
      for (const c of db.checkIns) {
        if (c.memberId !== memberId || !c.deviceId || Date.parse(c.at) <= since) continue;
        if (known.some((k) => k.memberId === memberId && k.deviceId === c.deviceId)) continue;
        known.push({ memberId, gymId: member.gymId, deviceId: c.deviceId });
        n++;
      }
      return n;
    }),

  /** The front desk checks a member in by hand, at a branch (default: the member's home branch). */
  ownerCheckIn: (memberId: string, branchId?: string | null, desk?: DeskOptions) =>
    write((db) => recordCheckIn(db, must(db.users.find((u) => u.id === memberId && u.role === 'member')), branchId, desk)),

  /** A branch's check-in code (default: the first branch's). */
  getCheckInCode: (gymId: string, branchId?: string | null) =>
    write((db) => checkInCodeOf(db, branchFor(db, gymId, branchId)!)),

  /** A new code for a branch; its old QR stops working. */
  rotateCheckInCode: (gymId: string, branchId?: string | null) =>
    write((db) => {
      const b = branchFor(db, gymId, branchId)!;
      db.checkInCodes = { ...db.checkInCodes, [b]: newCheckInCode() };
      return db.checkInCodes[b];
    }),

  listMemberCheckIns: (memberId: string) =>
    read((db) => db.checkIns.filter((c) => c.memberId === memberId).sort((a, b) => b.at.localeCompare(a.at))),

  listCheckIns: (gymId: string) =>
    read((db) => db.checkIns.filter((c) => c.gymId === gymId).sort((a, b) => b.at.localeCompare(a.at))),

  /** Each member's last visit and visits in the last 30 days, like member_activity() on Supabase. */
  memberActivity: (gymId: string) =>
    read((db): MemberActivity[] => {
      const since = Date.now() - 30 * 86_400_000;
      return db.users.filter((u) => u.gymId === gymId && u.role === 'member').map((u) => {
        const visits = db.checkIns.filter((c) => c.memberId === u.id).map((c) => c.at).sort();
        return {
          memberId: u.id,
          lastVisit: visits.at(-1) ?? null,
          visits30d: visits.filter((at) => new Date(at).getTime() >= since).length,
        };
      });
    }),

  /** The owner's report for a month (yyyy-mm), like gym_report() on Supabase, in the phone's time zone. With a branch: that branch only. */
  report: (gymId: string, month: string, branchId?: string | null) =>
    read((db): GymReport => {
      const [y, m] = month.split('-').map(Number);
      const prevMonth = todayKey(new Date(y, m - 2, 1)).slice(0, 7);
      const inMonth = (iso: string, key = month) => todayKey(new Date(iso)).startsWith(key);
      const here = (x: { branchId?: string | null }) => !branchId || x.branchId === branchId;
      const pays = db.payments.filter((p) => p.gymId === gymId && here(p));
      const thisMonth = pays.filter((p) => inMonth(p.paidAt));
      const methods = new Map<PaymentMethod, { amount: number; count: number }>();
      for (const p of thisMonth) {
        const cur = methods.get(p.method) ?? { amount: 0, count: 0 };
        methods.set(p.method, { amount: cur.amount + p.amount, count: cur.count + 1 });
      }
      const visits = db.checkIns.filter((c) => c.gymId === gymId && here(c) && inMonth(c.at));
      const byDay = Array.from({ length: new Date(y, m, 0).getDate() }, () => 0);
      const byHour = Array.from({ length: 24 }, () => 0);
      for (const c of visits) {
        const d = new Date(c.at);
        byDay[d.getDate() - 1]++;
        byHour[d.getHours()]++;
      }
      return {
        month,
        income: thisMonth.reduce((s, p) => s + p.amount, 0),
        incomePrev: pays.filter((p) => inMonth(p.paidAt, prevMonth)).reduce((s, p) => s + p.amount, 0),
        payments: thisMonth.length,
        byMethod: [...methods].map(([method, v]) => ({ method, ...v })).sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method)),
        newMembers: db.users.filter((u) => u.gymId === gymId && u.role === 'member' && here(u) && inMonth(u.createdAt)).length,
        visits: visits.length,
        visitors: new Set(visits.map((c) => c.memberId).filter(Boolean)).size,
        byDay,
        byHour,
      };
    }),

  /**
   * Days each member came this week (from Monday), month or year, most first; a day counts once and
   * members who hide themselves are left out (the gym_leaderboard() function on Supabase).
   */
  leaderboard: (gymId: string, period: LeaderboardPeriod = 'month') =>
    read((db): LeaderboardRow[] => {
      const since = periodStart(period);
      const days = new Map<string, Set<string>>();
      for (const c of db.checkIns) {
        const day = todayKey(new Date(c.at));
        if (c.memberId && c.gymId === gymId && day >= since) days.set(c.memberId, (days.get(c.memberId) ?? new Set()).add(day));
      }
      const visits = new Map([...days].map(([id, set]) => [id, set.size]));
      const rows = db.users
        .filter((u) => u.role === 'member' && visits.has(u.id) && !u.hideFromLeaderboard)
        .map((u) => ({ memberId: u.id, name: u.name, visits: visits.get(u.id)!, rank: 0 }))
        .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
      rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].visits === r.visits ? rows[i - 1].rank : i + 1));
      return rows;
    }),

  // ---------- Body progress ----------
  listBodyLogs: (memberId: string) =>
    read((db) => db.bodyLogs.filter((b) => b.memberId === memberId).sort((a, b) => a.date.localeCompare(b.date))),

  addBodyLog: (log: Omit<BodyLog, 'id' | 'date'>) =>
    write((db) => {
      const created = { ...log, id: id('b'), date: new Date().toISOString() };
      db.bodyLogs.push(created);
      return created;
    }),

  // ---------- Progress photos (private to the member) ----------
  listProgressPhotos: (memberId: string) =>
    read((db) => (db.progressPhotos ?? []).filter((p) => p.memberId === memberId).sort((a, b) => b.takenAt.localeCompare(a.takenAt))),

  addProgressPhoto: (input: { memberId: string; photo: string }) =>
    write((db) => {
      const created: ProgressPhoto = { id: id('pp'), memberId: input.memberId, takenAt: new Date().toISOString(), photo: input.photo };
      db.progressPhotos = [...(db.progressPhotos ?? []), created];
      return created;
    }),

  deleteProgressPhoto: (photoId: string) =>
    write((db) => {
      db.progressPhotos = (db.progressPhotos ?? []).filter((p) => p.id !== photoId);
      return photoId;
    }),

  // ---------- Food ----------
  listFoodLogs: (memberId: string, date: string) =>
    read((db) => db.foodLogs.filter((f) => f.memberId === memberId && f.date === date)),

  addFoodLog: (log: Omit<FoodLog, 'id'>) =>
    write((db) => {
      const created = { ...log, id: id('f') };
      db.foodLogs.push(created);
      return created;
    }),

  deleteFoodLog: (foodId: string) =>
    write((db) => {
      db.foodLogs = db.foodLogs.filter((f) => f.id !== foodId);
      return foodId;
    }),

  // ---------- Community ----------
  listPosts: (gymId: string) =>
    read((db) => db.posts.filter((p) => p.gymId === gymId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),

  createPost: (input: { gymId: string; authorId: string; kind: PostKind; text: string; photo?: string }) =>
    write((db) => {
      const post: Post = { ...input, id: id('post'), createdAt: new Date().toISOString(), likes: [], comments: [] };
      db.posts.push(post);
      return post;
    }),

  toggleLike: (postId: string, userId: string) =>
    write((db) => {
      const post = must(db.posts.find((p) => p.id === postId));
      post.likes = post.likes.includes(userId) ? post.likes.filter((l) => l !== userId) : [...post.likes, userId];
      return postId;
    }),

  addComment: (postId: string, authorId: string, text: string) =>
    write((db) => {
      const post = must(db.posts.find((p) => p.id === postId));
      post.comments.push({ id: id('c'), authorId, text: text.trim(), createdAt: new Date().toISOString() });
      const author = db.users.find((u) => u.id === post.authorId);
      if (author && author.id !== authorId) {
        notify(db, [author.id], 'comment', {
          name: db.users.find((u) => u.id === authorId)?.name ?? '', path: author.role === 'member' ? '/member/community' : '/owner/community',
        });
      }
      return postId;
    }),

  deleteComment: (postId: string, commentId: string) =>
    write((db) => {
      const post = must(db.posts.find((p) => p.id === postId));
      post.comments = post.comments.filter((c) => c.id !== commentId);
      return commentId;
    }),

  deletePost: (postId: string) =>
    write((db) => {
      db.posts = db.posts.filter((p) => p.id !== postId);
      return postId;
    }),

  // ---------- Announcements ----------
  /** The gym's announcements that someone with this role sees (members: for everyone and members). */
  listAnnouncements: (gymId: string, role?: Role | null) =>
    read((db) =>
      db.announcements.filter((a) => a.gymId === gymId && seesAnnouncement(a.audience, role))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    ),

  /** The owner's announcement, also saved in the inbox of the people it is for (not the owner's). */
  createAnnouncement: (input: Omit<Announcement, 'id' | 'createdAt'>) =>
    write((db) => {
      const audience = input.audience ?? 'everyone';
      if (!['everyone', 'members', 'staff'].includes(audience)) throw new AppError('errors.invalidInput');
      const created: Announcement = { ...input, audience, id: id('a'), createdAt: new Date().toISOString() };
      db.announcements.push(created);
      for (const u of db.users.filter((x) => x.gymId === input.gymId && x.role !== 'owner'
        && (audience === 'everyone' || (audience === 'members') === (x.role === 'member')))) {
        notify(db, [u.id], 'announcement', {
          title: created.title, body: created.body.slice(0, 500), announcement_id: created.id,
          path: u.role === 'member' ? '/member/today' : '/owner/more',
        });
      }
      return created;
    }),

  deleteAnnouncement: (announcementId: string) =>
    write((db) => {
      db.announcements = db.announcements.filter((a) => a.id !== announcementId);
      return announcementId;
    }),

  // ---------- Notifications ----------
  /** This person's notifications, newest first (the latest 200). */
  listNotifications: (userId: string) =>
    read((db) => (db.notifications ?? []).filter((n) => n.profileId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200)),

  /** Marks these notifications read, or all of them; returns how many changed. */
  markNotificationsRead: (userId: string, ids?: string[]) =>
    write((db) => {
      const now = new Date().toISOString();
      let n = 0;
      for (const x of db.notifications ?? []) {
        if (x.profileId === userId && !x.readAt && (!ids || ids.includes(x.id))) {
          x.readAt = now;
          n++;
        }
      }
      return n;
    }),
};

export type GymoApi = typeof mockApi;
