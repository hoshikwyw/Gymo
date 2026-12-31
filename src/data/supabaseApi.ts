/**
 * Supabase backend. Same functions and return shapes as mockApi.ts, so screens do not know
 * which one runs. Security is enforced by the database (supabase/migrations): this file only
 * maps rows to app types, uploads photos, and turns server errors into translated AppErrors.
 */
import type { AuthError, PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { isMyanmarMobile, loginEmail } from '../lib/phone';
import { useSession } from '../store/session';
import type { Database, Json } from './database.types';
import { cleanTransactionNo } from '../lib/transactionNo';
import { addDays, todayKey } from '../lib/dates';
import { faceValue } from '../lib/avatars';
import { AppError } from './errors';
import type { CreateGymInput, GymoApi, JoinInput, LiveTable } from './mockApi';
import type {
  Activity, ActivityKind, LiveCheckIn, SharedAccount, MissingMember, MissingReport, GymPerson, AnnouncementAudience, AppNotification, Announcement, BodyLog, Branch, BadgeIcon, BusyNow, Challenge, ClosureKind, Discount, DiscountKind, DiscountStat, Equipment, GuestPass, Feedback, FeedbackKind, Lead, LeadSource, LeadStatus, EquipmentRepair, GymClosure, FamilyPrice, Locker, LockerRental, Celebration, CelebrationLog, OccasionKind, CheckIn, ClassBooking, ClassInput, ClassReport, CashClose, CashDrawer, ComebackOffer, DayPass, DayPassOption, SalaryPayment, StaffMonthRow, StaffShift, MembershipType, TypeReportRow, Product, Sale, SaleItem, ShopReport, Expense, ExpenseCategory, ProfitReport, RecurringExpense, PtPack, PtPackage, PtReport, PtSession, ClassSpots, Exercise, FoodLog, Gym, GymClass, Payment, PaymentMethod, PlanDay, Post, PricingOption, ProgressPhoto, User,
  PayTo, PlanId, Reminder, RenewalRequest, SubscriptionPayment, WeekHours, WorkoutLog, WorkoutPlan,
} from './types';

type Tables = Database['public']['Tables'];
type Row<T extends keyof Tables> = Tables[T]['Row'];

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Server errors raised by our SQL use an i18n key as the message; others are mapped here. */
type ServerError = Pick<PostgrestError | AuthError | Error, 'message'> & { code?: string };
type Result<T> = { data: T; error: null } | { data: null; error: ServerError };

function toAppError(e: ServerError): Error {
  const msg = e.message ?? '';
  if (msg.startsWith('errors.')) return new AppError(msg);
  if (e.code === '23505') return new AppError('errors.phoneTaken');
  if (e.code === '42501') return new AppError('errors.notAllowed');
  if (e.code === 'PGRST116') return new AppError('errors.notFound');
  if (e.code === 'invalid_credentials') return new AppError('errors.wrongLogin');
  if (e.code === 'weak_password') return new AppError('errors.weakPassword');
  if (e.code === 'same_password') return new AppError('errors.samePassword');
  if (e.code === 'session_not_found') return new AppError('errors.sessionEnded');
  if (e.code === 'over_request_rate_limit' || e.code === 'over_email_send_rate_limit') return new AppError('errors.tooMany');
  if (/fetch|network|load failed/i.test(msg)) return new AppError('errors.network');
  return Object.assign(new Error(msg || 'Unknown server error'), { cause: e });
}

/** Unwraps a Supabase response, throwing a translated error on failure. */
async function qMaybe<T>(req: PromiseLike<Result<T>>): Promise<T | null> {
  let res: Result<T>;
  try {
    res = await req;
  } catch (e) {
    throw toAppError(e as Error);
  }
  if (res.error) throw toAppError(res.error);
  return res.data;
}

/** Like qMaybe, for results that must be there (lists, single rows). */
export async function q<T>(req: PromiseLike<Result<T>>): Promise<NonNullable<T>> {
  const data = await qMaybe(req);
  if (data === null || data === undefined) throw new AppError('errors.notFound');
  return data as NonNullable<T>;
}

/** App objects stored in jsonb columns (plan days, gym pricing). */
const json = (value: unknown) => value as NonNullable<Json>;

/** For deletes: the policies silently skip rows you may not delete, so zero rows means "not allowed". */
async function deleted(req: PromiseLike<Result<{ id: string }[]>>, id: string) {
  const rows = await q(req);
  if (!rows?.length) throw new AppError('errors.notAllowed');
  return id;
}

// ---------------------------------------------------------------------------
// Rows → app types
// ---------------------------------------------------------------------------

const toReminder = (r: Row<'reminders'>): Reminder => ({
  id: r.id, memberId: r.member_id, sentBy: r.sent_by, channel: r.channel as Reminder['channel'], createdAt: r.created_at,
  kind: r.kind as Reminder['kind'],
});

const toUser = (r: Row<'profiles'>): User => ({
  id: r.id,
  gymId: r.gym_id,
  role: r.role,
  name: r.name,
  phone: r.phone,
  createdAt: r.created_at,
  appLinked: r.auth_user_id !== null,
  mustChangePassword: r.must_change_password,
  membershipEnd: r.membership_end,
  birthMonth: r.birth_month,
  birthDay: r.birth_day,
  familyId: r.family_id,
  hideFromLeaderboard: r.hide_from_leaderboard,
  avatar: r.avatar ?? undefined,
  pausedUntil: r.paused_until,
  planId: r.plan_id,
  planDay: r.plan_day,
  goal: r.goal ?? undefined,
  goalWeightKg: r.goal_weight_kg ?? undefined,
  heightCm: r.height_cm ?? undefined,
  branchId: r.branch_id,
  referralCode: r.referral_code,
  referredBy: r.referred_by,
});

const toBranch = (r: Row<'branches'>): Branch => ({
  id: r.id, gymId: r.gym_id, name: r.name, address: r.address, phone: r.phone, createdAt: r.created_at,
});

export const toGym = (r: Row<'gyms'>): Gym => ({
  id: r.id, name: r.name, joinCode: r.join_code, phone: r.phone, address: r.address,
  pricing: r.pricing as unknown as PricingOption[],
  hours: r.hours as unknown as WeekHours | null,
  plan: r.plan as PlanId, onTrial: r.on_trial, paidUntil: r.paid_until, referralDays: r.referral_days,
  comeback: r.comeback_kind && r.comeback_value != null && r.comeback_until
    ? { kind: r.comeback_kind as ComebackOffer['kind'], value: r.comeback_value, until: r.comeback_until } : null,
  dayPasses: r.day_pass_options as unknown as DayPassOption[],
  allowOwing: r.allow_owing,
  showBusy: r.show_busy,
  missingDays: r.missing_days,
  guestPasses: r.guest_passes,
  birthdayGiftDays: r.birthday_gift_days,
  lockerPrice: r.locker_price,
  familyPricing: r.family_pricing as unknown as FamilyPrice[],
});
const toChallenge = (r: Row<'challenges'>): Challenge => ({
  id: r.id, gymId: r.gym_id, title: r.title, goal: r.goal, starts: r.starts, ends: r.ends, icon: r.icon as BadgeIcon, createdAt: r.created_at,
});

const toFeedback = (r: {
  id: string; kind: string; rating: number | null; text: string; anonymous: boolean; member_id: string | null; member_name: string | null;
  reply: string | null; replied_at: string | null; created_at: string;
}): Feedback => ({
  id: r.id, kind: r.kind as FeedbackKind, rating: r.rating, text: r.text, anonymous: r.anonymous, memberId: r.member_id,
  memberName: r.member_name, reply: r.reply, repliedAt: r.replied_at, createdAt: r.created_at,
});

const toLead = (r: Row<'leads'>): Lead => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, name: r.name, phone: r.phone, source: r.source as LeadSource, note: r.note,
  followUp: r.follow_up, status: r.status as LeadStatus, memberId: r.member_id, contactedAt: r.contacted_at, closedAt: r.closed_at,
  createdBy: r.created_by, createdAt: r.created_at, guestOf: r.guest_of,
});

const toGuestPass = (r: Row<'guest_passes'>): GuestPass => ({
  id: r.id, gymId: r.gym_id, memberId: r.member_id, name: r.name, phone: r.phone, expiresOn: r.expires_on, usedAt: r.used_at,
  usedBy: r.used_by, branchId: r.branch_id, leadId: r.lead_id, createdAt: r.created_at,
});

const toClosure = (r: Row<'gym_closures'> & { closure_extensions: { member_id: string; days: number }[] }): GymClosure => ({
  id: r.id, gymId: r.gym_id, starts: r.starts, ends: r.ends, kind: r.kind as ClosureKind, reason: r.reason, extend: r.extend,
  appliedAt: r.applied_at, createdAt: r.created_at,
  extensions: r.closure_extensions.map((e) => ({ memberId: e.member_id, days: e.days })),
});

const toEquipment = (r: Row<'equipment'>): Equipment => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, name: r.name, area: r.area, serviceMonths: r.service_months, lastService: r.last_service,
  brokenAt: r.broken_at, brokenNote: r.broken_note, brokenBy: r.broken_by, fixedAt: r.fixed_at, active: r.active, createdAt: r.created_at,
});
const toLocker = (r: Row<'lockers'>): Locker => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, number: r.number, active: r.active, createdAt: r.created_at,
});
const toLockerRental = (r: Row<'locker_rentals'>): LockerRental => ({
  id: r.id, gymId: r.gym_id, lockerId: r.locker_id, memberId: r.member_id, paymentId: r.payment_id, fromDate: r.from_date,
  until: r.until, endedAt: r.ended_at, rentedBy: r.rented_by, createdAt: r.created_at,
});
const toDayPass = (r: Row<'day_passes'> & { day_pass_visits?: { at: string }[] }): DayPass => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, saleId: r.sale_id, soldBy: r.sold_by, pass: r.pass, visits: r.visits, price: r.price,
  name: r.name, phone: r.phone, lastDay: r.last_day, used: r.used, createdAt: r.created_at,
  lastVisitAt: (r.day_pass_visits ?? []).map((v) => v.at).sort().at(-1) ?? null,
});

export const toSubscriptionPayment = (r: Row<'subscription_payments'>): SubscriptionPayment => ({
  id: r.id, gymId: r.gym_id, gymName: r.gym_name ?? undefined, plan: r.plan as PlanId, months: r.months, amount: r.amount, method: r.method,
  transactionNo: r.transaction_no ?? undefined, proof: r.proof_path, status: r.status as SubscriptionPayment['status'],
  note: r.note ?? undefined, createdAt: r.created_at, decidedAt: r.decided_at ?? undefined,
});

const toClass = (r: Row<'gym_classes'>): GymClass => ({
  id: r.id, gymId: r.gym_id, weekday: r.weekday, startsAt: r.starts_at.slice(0, 5), minutes: r.minutes, name: r.name, coach: r.coach,
  spots: r.spots,
});
const fromClass = (c: ClassInput) => ({
  weekday: c.weekday, starts_at: c.startsAt, minutes: c.minutes, name: c.name.trim(), coach: c.coach.trim(), spots: c.spots || null,
});
const toRenewal = (r: Row<'renewal_requests'>): RenewalRequest => ({
  id: r.id, gymId: r.gym_id, memberId: r.member_id, months: r.months, amount: r.amount, method: r.method,
  transactionNo: r.transaction_no, proof: r.proof_path, status: r.status as RenewalRequest['status'],
  note: r.note ?? undefined, createdAt: r.created_at, decidedAt: r.decided_at ?? undefined, typeId: r.membership_type_id,
  discountId: r.discount_id, discountOff: r.discount_off,
});

const toShift = (r: Row<'staff_shifts'>): StaffShift => ({
  id: r.id, gymId: r.gym_id, staffId: r.staff_id, branchId: r.branch_id, clockIn: r.clock_in, clockOut: r.clock_out,
  lateMinutes: r.late_minutes, forgot: r.forgot,
});
const toSalaryPayment = (r: Row<'salary_payments'>): SalaryPayment => ({
  id: r.id, gymId: r.gym_id, staffId: r.staff_id, month: r.month.slice(0, 7), amount: r.amount, expenseId: r.expense_id, createdAt: r.created_at,
});
/** "06:00:00" from Postgres as "06:00". */
const hhmm = (time: string | null) => (time ? time.slice(0, 5) : null);

const toMembershipType = (r: Row<'membership_types'>): MembershipType => ({
  id: r.id, gymId: r.gym_id, name: r.name, note: r.note, prices: r.prices as unknown as PricingOption[], active: r.active, createdAt: r.created_at,
});

const toBooking = (r: Row<'class_bookings'>): ClassBooking => ({
  id: r.id, gymId: r.gym_id, classId: r.class_id, date: r.class_date, memberId: r.member_id, waiting: r.waiting, createdAt: r.created_at,
  attended: r.attended,
});

const toExpense = (r: Row<'expenses'>): Expense => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, category: r.category as ExpenseCategory, amount: r.amount, spentOn: r.spent_on,
  note: r.note, recurringId: r.recurring_id, cashCloseId: r.cash_close_id, createdAt: r.created_at,
});
const toProduct = (r: Row<'products'>): Product => ({
  id: r.id, gymId: r.gym_id, name: r.name, price: r.price, stock: r.stock, lowAt: r.low_at, active: r.active, createdAt: r.created_at,
});
const toSale = (r: Row<'sales'> & { sale_items?: Row<'sale_items'>[] }): Sale => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, soldBy: r.sold_by, method: r.method, total: r.total, soldAt: r.sold_at,
  items: (r.sale_items ?? []).map((i): SaleItem => ({ productId: i.product_id, name: i.name, price: i.price, qty: i.qty })),
});
const toCashClose = (r: Row<'cash_closes'>): CashClose => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, closedBy: r.closed_by, openedAt: r.opened_at, closedAt: r.closed_at,
  opening: r.opening, cashIn: r.cash_in, payments: r.payments, shopIn: r.shop_in, sales: r.sales, paidOut: r.paid_out, expected: r.expected, counted: r.counted,
  difference: r.difference ?? r.counted - r.expected, taken: r.taken, note: r.note, requestId: r.request_id ?? undefined,
});
const toRecurringExpense = (r: Row<'recurring_expenses'>): RecurringExpense => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, category: r.category as ExpenseCategory, amount: r.amount, note: r.note,
  day: r.day, lastMonth: r.last_month,
});
const monthEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

const toPtPackage = (r: Row<'pt_packages'>): PtPackage => ({
  id: r.id, gymId: r.gym_id, name: r.name, sessions: r.sessions, price: r.price, days: r.days,
});
const toPtPack = (r: Row<'pt_packs'>): PtPack => ({
  id: r.id, gymId: r.gym_id, memberId: r.member_id, name: r.name, coach: r.coach, sessions: r.sessions, used: r.used,
  price: r.price, endsOn: r.ends_on, paymentId: r.payment_id, createdAt: r.created_at,
});
const toPtSession = (r: Row<'pt_sessions'>): PtSession => ({
  id: r.id, gymId: r.gym_id, packId: r.pack_id, memberId: r.member_id, coach: r.coach, at: r.at,
});

const toExercise = (r: Row<'exercises'>): Exercise => ({
  id: r.id, gymId: r.gym_id, name: r.name, nameMy: r.name_my ?? undefined, muscle: r.muscle,
  videoUrl: r.video_url ?? undefined, notes: r.notes ?? undefined,
});

const toPlan = (r: Row<'plans'>): WorkoutPlan => ({
  id: r.id, gymId: r.gym_id, name: r.name, level: r.level, days: r.days as unknown as PlanDay[],
});

const toPayment = (r: Row<'payments'>): Payment => ({
  id: r.id, gymId: r.gym_id, memberId: r.member_id, amount: r.amount, method: r.method, months: r.months ?? undefined, ptSessions: r.pt_sessions ?? undefined, paidAt: r.paid_at,
  proof: r.proof_path ?? undefined, transactionNo: r.transaction_no ?? undefined, branchId: r.branch_id, typeId: r.membership_type_id,
  comeback: r.comeback, owed: r.owed, paysOff: r.pays_off, lockerMonths: r.locker_months ?? undefined,
  familyId: r.family_id, familySize: r.family_size ?? undefined, discountId: r.discount_id, discountOff: r.discount_off,
});

const toDiscount = (r: Row<'discounts'>): Discount => ({
  id: r.id, gymId: r.gym_id, name: r.name, code: r.code, kind: r.kind as DiscountKind, value: r.value, starts: r.starts, ends: r.ends,
  maxUses: r.max_uses, stoppedAt: r.stopped_at, createdAt: r.created_at,
});

const toActivity = (r: Row<'activity_log'>): Activity => ({
  id: r.id, gymId: r.gym_id, branchId: r.branch_id, actorId: r.actor_id, actorName: r.actor_name, actorRole: r.actor_role,
  kind: r.kind as ActivityKind, memberId: r.member_id, memberName: r.member_name, amount: r.amount,
  detail: (r.detail ?? {}) as Record<string, unknown>, flagged: r.flagged, at: r.at,
});

const toWorkoutLog = (r: Row<'workout_logs'>): WorkoutLog => ({
  id: r.id, memberId: r.member_id, planId: r.plan_id ?? '', dayIndex: r.day_index, completed: r.completed, doneAt: r.done_at,
  weights: r.weights as Record<string, number>,
});

const toCheckIn = (r: Row<'check_ins'>): CheckIn => ({
  id: r.id, gymId: r.gym_id, memberId: r.member_id, at: r.at, branchId: r.branch_id,
  deviceId: r.device_id, newPhone: r.new_phone,
});

const toBodyLog = (r: Row<'body_logs'>): BodyLog => ({
  id: r.id, memberId: r.member_id, date: r.date, weightKg: r.weight_kg, waistCm: r.waist_cm ?? undefined,
});

const toAnnouncement = (r: Row<'announcements'>): Announcement => ({
  id: r.id, gymId: r.gym_id, title: r.title, body: r.body, createdAt: r.created_at, audience: r.audience as AnnouncementAudience,
});

const toNotification = (r: Row<'notifications'>): AppNotification => ({
  id: r.id, profileId: r.profile_id, kind: r.kind, sender: r.sender === 'gymo' ? 'gymo' : 'gym', createdAt: r.created_at,
  readAt: r.read_at ?? undefined,
  data: r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data as Record<string, unknown> : {},
});

// ---------------------------------------------------------------------------
// Photos: private bucket, shown through short-lived signed links
// ---------------------------------------------------------------------------

const LIVE_TABLES: LiveTable[] = ['posts', 'comments', 'post_likes', 'announcements', 'check_ins', 'notifications'];

const BUCKET = 'photos';
const LINK_SECONDS = 60 * 60;
/** Signed links are cached so a refetch keeps the same URL and the browser does not download the photo again. */
const links = new Map<string, { url: string; expires: number }>();

const uuid = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------------------------------------------------------------------------
// The API
// ---------------------------------------------------------------------------

export function createSupabaseApi(sb: SupabaseClient<Database>): GymoApi {
  const photos = sb.storage.from(BUCKET);

  async function signedUrls(paths: (string | null)[]) {
    const soon = Date.now() + 5 * 60 * 1000;
    const need = [...new Set(paths.filter((p): p is string => !!p))].filter((p) => (links.get(p)?.expires ?? 0) < soon);
    if (need.length) {
      const { data } = await photos.createSignedUrls(need, LINK_SECONDS);
      // A missing photo should not break the whole list, so errors here just leave the photo out.
      for (const d of data ?? []) {
        if (d.path && d.signedUrl) links.set(d.path, { url: d.signedUrl, expires: Date.now() + LINK_SECONDS * 1000 });
      }
    }
    return (path: string | null) => (path ? links.get(path)?.url : undefined);
  }

  /**
   * Uploads a photo (a data: URL from compressImage, or a link to an existing photo) and returns its path.
   * Storage rules depend on the folder: only I can read <gym>/<me>/private/, and only the gym's staff
   * and the member who paid can read <gym>/<me>/payments/.
   */
  async function uploadPhoto(photo: string, folder?: 'private' | 'payments' | 'billing' | 'avatar') {
    const { userId, gymId } = useSession.getState();
    if (!userId || !gymId) throw new AppError('errors.notAllowed');
    let blob: Blob;
    try {
      blob = await (await fetch(photo)).blob();
    } catch {
      throw new AppError('errors.photo');
    }
    const path = `${gymId}/${userId}/${folder ? `${folder}/` : ''}${uuid()}.jpg`;
    await q(photos.upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false }));
    return path;
  }

  const removePhoto = (path: string | null | undefined) => {
    // Best effort: a leftover file is harmless, a failed delete must not undo the user's action.
    if (path) void photos.remove([path]);
  };

  /** Every file under a folder, at any depth (Storage lists one folder at a time). */
  async function listFiles(folder: string): Promise<string[]> {
    const found: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await photos.list(folder, { limit: 1000, offset });
      if (error) throw toAppError(error);
      for (const item of data) {
        const path = `${folder}/${item.name}`;
        // Folders have no id.
        if (item.id) found.push(path);
        else found.push(...await listFiles(path));
      }
      if (data.length < 1000) return found;
    }
  }

  /**
   * Removes the files under a folder before an account is deleted: the database cannot remove
   * Storage files. Files the rules keep (payment screenshots the gym or Gymo still use) stay.
   */
  async function removeFolder(folder: string) {
    const files = await listFiles(folder);
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await photos.remove(files.slice(i, i + 100));
      if (error) throw toAppError(error);
    }
  }

  async function signedOutAfterDeletion() {
    links.clear();
    // The login no longer exists on the server: only this device's session is left to clear.
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  }

  async function myProfile(): Promise<User | null> {
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const row = await qMaybe(sb.from('profiles').select('*').eq('auth_user_id', data.session.user.id).maybeSingle());
    return row ? toUser(row) : null;
  }

  /** Signs up a new phone, or signs in if the phone already has an account (for example an earlier join that failed half way). */
  async function signUpOrIn(phone: string, password: string) {
    if (!isMyanmarMobile(phone)) throw new AppError('errors.phoneInvalid');
    if (password.length < 8) throw new AppError('errors.weakPassword');
    const email = loginEmail(phone);
    const up = await sb.auth.signUp({ email, password }).catch((e: Error) => { throw toAppError(e); });
    if (up.error?.code === 'user_already_exists') {
      const inRes = await sb.auth.signInWithPassword({ email, password });
      if (inRes.error) throw inRes.error.code === 'invalid_credentials' ? new AppError('errors.alreadyInGym') : toAppError(inRes.error);
      return;
    }
    if (up.error) throw toAppError(up.error);
    // Hosted projects confirm emails by default; these addresses cannot receive mail, so that must be off.
    if (!up.data.session) throw new AppError('errors.authSetup');
  }

  /** Runs the gym step after signing in; if it fails, signs out so no half-joined session stays. */
  async function withAccount(phone: string, password: string, then: () => Promise<Row<'profiles'>>) {
    await signUpOrIn(phone, password);
    try {
      return toUser(await then());
    } catch (e) {
      await sb.auth.signOut({ scope: 'local' });
      throw e;
    }
  }

  const api: GymoApi = {
    // ---------- Auth ----------
    demoUsers: async () => [],

    login: async (phone, password) => {
      if (!isMyanmarMobile(phone)) throw new AppError('errors.phoneInvalid');
      const res = await sb.auth.signInWithPassword({ email: loginEmail(phone), password })
        .catch((e: Error) => { throw toAppError(e); });
      if (res.error) throw toAppError(res.error);
      const me = await myProfile();
      if (!me) {
        await sb.auth.signOut({ scope: 'local' });
        throw new AppError('errors.noGym');
      }
      return me;
    },

    gymByCode: async (code) => {
      const rows = await q(sb.rpc('gym_by_code', { code }));
      if (!rows.length) throw new AppError('errors.invalidCode');
      return rows[0].name;
    },

    joinGym: async (input: JoinInput) => {
      // Check the code first, so a typo does not create an account.
      await api.gymByCode(input.code);
      return withAccount(input.phone, input.password, () =>
        q(sb.rpc('join_gym', { code: input.code, member_name: input.name, member_phone: input.phone, ref: input.ref || undefined }).single()));
    },

    createGym: async (input: CreateGymInput) =>
      withAccount(input.phone, input.password, () =>
        q(sb.rpc('create_gym', { gym_name: input.gymName, owner_name: input.name, owner_phone: input.phone }).single())),

    logout: async () => {
      links.clear();
      await sb.auth.signOut({ scope: 'local' });
    },

    /** Who is signed in: a user, null (signed out or removed from the gym), or undefined when offline. */
    restore: async () => {
      try {
        return await myProfile();
      } catch (e) {
        if (e instanceof AppError && e.message === 'errors.network') return undefined;
        throw e;
      }
    },

    onSignedOut: (cb) => {
      const { data } = sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') cb();
      });
      return () => data.subscription.unsubscribe();
    },

    subscribe: (gymId, onChange) => {
      const channel = sb.channel(`gym-${gymId}`);
      for (const table of LIVE_TABLES) {
        // Tables with a gym_id are filtered to this gym. Filters skip delete events, so deletes are
        // heard unfiltered: they carry only an id, and an extra refresh is harmless.
        const byGym = table === 'posts' || table === 'announcements' || table === 'check_ins';
        if (byGym) {
          channel
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `gym_id=eq.${gymId}` }, () => onChange(table))
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `gym_id=eq.${gymId}` }, () => onChange(table))
            .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, () => onChange(table));
        } else {
          channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table));
        }
      }
      // After a dropped connection (phone asleep, network lost) changes may have been missed,
      // so a reconnect refreshes everything live.
      let connectedBefore = false;
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        if (connectedBefore) LIVE_TABLES.forEach(onChange);
        connectedBefore = true;
      });
      return () => {
        void sb.removeChannel(channel);
      };
    },

    getUser: async (userId) => toUser(await q(sb.from('profiles').select('*').eq('id', userId).single())),

    resetDemo: async () => {},

    // ---------- Gym ----------
    getGym: async (gymId) => toGym(await q(sb.from('gyms').select('*').eq('id', gymId).single())),

    updateGym: async (gymId, patch) =>
      toGym(await q(sb.from('gyms').update({
        name: patch.name, phone: patch.phone, address: patch.address,
        pricing: patch.pricing && json(patch.pricing),
        ...('hours' in patch ? { hours: patch.hours ? json(patch.hours) : null } : {}),
        referral_days: patch.referralDays,
      }).eq('id', gymId).select().single())),

    // ---------- Timetable ----------
    listClasses: async (gymId) =>
      (await q(sb.from('gym_classes').select('*').eq('gym_id', gymId).order('weekday').order('starts_at'))).map(toClass),

    addClasses: async (gymId, input, weekdays) => {
      const rows: Row<'gym_classes'>[] = await q(sb.from('gym_classes')
        .insert(weekdays.map((weekday) => ({ ...fromClass({ ...input, weekday }), gym_id: gymId }))).select());
      return rows.map(toClass);
    },

    updateClass: async (classId, input) => {
      const row: Row<'gym_classes'> = await q(sb.from('gym_classes').update(fromClass(input)).eq('id', classId).select().single());
      return toClass(row);
    },

    deleteClass: async (classId) => deleted(sb.from('gym_classes').delete().eq('id', classId).select('id'), classId),

    // The server knows who is asking: members get their own booking, the front desk everyone's.
    listClassSpots: async () =>
      (await q(sb.rpc('class_spots'))).map((r): ClassSpots => ({
        classId: r.class_id, date: r.class_date, booked: r.booked, waiting: r.waiting,
        mine: (r.mine as ClassSpots['mine']) ?? null, place: r.place ?? null,
      })),

    listClassBookings: async (classId, day) =>
      (await q(sb.from('class_bookings').select('*').eq('class_id', classId).eq('class_date', day)
        .order('waiting').order('created_at'))).map(toBooking),

    bookClass: async (memberId, classId, day) =>
      toBooking(await q(sb.rpc('book_class', { class: classId, on_date: day, member: memberId }).single())),

    cancelBooking: async (memberId, classId, day) =>
      await q(sb.rpc('cancel_booking', { class: classId, on_date: day, member: memberId })),

    markAttendance: async (classId, day, memberId, came) =>
      // The generated types can't say a boolean argument may be null; the function takes null as "not marked".
      toBooking(await q(sb.rpc('mark_attendance', { class: classId, on_date: day, member: memberId, came: came as boolean }).single())),

    // Members see their own bookings, the front desk everyone's.
    listMemberBookings: async (memberId) => {
      const day = (n: number) => todayKey(addDays(new Date(), n));
      return (await q(sb.from('class_bookings').select('*').eq('member_id', memberId).eq('waiting', false)
        .gte('class_date', day(-30)).lte('class_date', day(0)).order('class_date', { ascending: false }))).map(toBooking);
    },

    classReport: async (_gymId, month) => {
      const r = (await q(sb.rpc('class_report', { month: `${month}-01` }))) as unknown as {
        classes: ClassReport['classes']; missers: { member_id: string; name: string; missed: number; booked: number }[];
      };
      return { classes: r.classes, missers: r.missers.map(({ member_id, ...m }) => ({ memberId: member_id, ...m })) };
    },

    // ---------- Expenses (owner) ----------
    listExpenses: async (gymId, month) =>
      (await q(sb.from('expenses').select('*').eq('gym_id', gymId).gte('spent_on', `${month}-01`).lte('spent_on', monthEnd(month))
        .order('spent_on', { ascending: false }).order('created_at', { ascending: false }))).map(toExpense),

    addExpense: async (gymId, input) =>
      toExpense(await q(sb.from('expenses').insert({
        gym_id: gymId, branch_id: input.branchId, category: input.category, amount: input.amount, spent_on: input.spentOn, note: input.note.trim(),
      }).select().single())),

    updateExpense: async (expenseId, input) =>
      toExpense(await q(sb.from('expenses').update({
        branch_id: input.branchId, category: input.category, amount: input.amount, spent_on: input.spentOn, note: input.note.trim(),
      }).eq('id', expenseId).select().single())),

    deleteExpense: async (expenseId) => deleted(sb.from('expenses').delete().eq('id', expenseId).select('id'), expenseId),

    listRecurringExpenses: async (gymId) =>
      (await q(sb.from('recurring_expenses').select('*').eq('gym_id', gymId).order('day').order('amount', { ascending: false })))
        .map(toRecurringExpense),

    // The database adds this month's expense right away if its day has come.
    addRecurringExpense: async (gymId, input) =>
      toRecurringExpense(await q(sb.from('recurring_expenses').insert({
        gym_id: gymId, branch_id: input.branchId, category: input.category, amount: input.amount, note: input.note.trim(), day: input.day,
      }).select().single())),

    updateRecurringExpense: async (recurringId, input) =>
      toRecurringExpense(await q(sb.from('recurring_expenses').update({
        branch_id: input.branchId, category: input.category, amount: input.amount, note: input.note.trim(), day: input.day,
      }).eq('id', recurringId).select().single())),

    deleteRecurringExpense: async (recurringId) =>
      deleted(sb.from('recurring_expenses').delete().eq('id', recurringId).select('id'), recurringId),

    profitReport: async (_gymId, month, branchId) => {
      const r = (await q(sb.rpc('profit_report', { month: `${month}-01`, branch: branchId ?? undefined }))) as unknown as {
        months: ProfitReport['months']; by_category: ProfitReport['byCategory']; shared: number;
      };
      return { months: r.months, byCategory: r.by_category, shared: r.shared };
    },

    // ---------- Cash close ----------
    cashDrawer: async (_gymId, _userId, branchId) => {
      const r = (await q(sb.rpc('cash_drawer', { at_branch: branchId ?? undefined }))) as unknown as {
        branch_id: string; since: string; closed_before: boolean; last_by: string | null; last_note?: string | null;
        opening?: number; cash_in?: number; payments?: number;
        shop_in?: number; sales?: number;
      };
      return {
        branchId: r.branch_id, since: r.since, closedBefore: r.closed_before, lastBy: r.last_by, lastNote: r.last_note ?? null,
        opening: r.opening, cashIn: r.cash_in, payments: r.payments, shopIn: r.shop_in, sales: r.sales,
      } satisfies CashDrawer;
    },

    closeCash: async (_gymId, _userId, input) =>
      toCashClose(await q(sb.rpc('close_cash', {
        // Null: the gym's first branch.
        at_branch: (input.branchId ?? null) as string, counted: input.counted, taken: input.taken,
        paid_out: input.paidOut.map((x) => ({ category: x.category, amount: x.amount, note: x.note.trim() })) as unknown as Json,
        note: input.note.trim(), request_id: input.requestId,
      }).single())),

    // Row security leaves the front desk only the closes they did.
    listCashCloses: async (gymId, _userId, month) => {
      const [y, m] = month.split('-').map(Number);
      return (await q(sb.from('cash_closes').select('*').eq('gym_id', gymId)
        .gte('closed_at', new Date(y, m - 1, 1).toISOString()).lt('closed_at', new Date(y, m, 1).toISOString())
        .order('closed_at', { ascending: false }))).map(toCashClose);
    },

    // ---------- Shop ----------
    listProducts: async (gymId) =>
      (await q(sb.from('products').select('*').eq('gym_id', gymId).order('active', { ascending: false }).order('created_at'))).map(toProduct),

    saveProduct: async (gymId, input, productId) => {
      const row = { name: input.name.trim(), price: input.price, low_at: input.lowAt };
      return toProduct(await q(productId
        ? sb.from('products').update({ ...row, ...(input.active === undefined ? {} : { active: input.active }) }).eq('id', productId).select().single()
        : sb.from('products').insert({ ...row, gym_id: gymId, stock: input.stock ?? null }).select().single()));
    },

    restockProduct: async (productId, qty, cost) =>
      toProduct(await q(sb.rpc('restock_product', { product: productId, qty, cost: cost ?? undefined }).single())),

    sell: async (_gymId, _userId, lines, method, branchId, desk = {}) => {
      const s = (await q(sb.rpc('sell', {
        items: lines.map((l) => ({ product: l.productId, qty: l.qty })) as unknown as Json, method,
        at_branch: branchId ?? undefined, request_id: desk.requestId, happened_at: desk.at,
      }).single())) as unknown as { id: string };
      // The RPC returns the sale without its lines: read them back.
      return toSale(await q(sb.from('sales').select('*, sale_items(*)').eq('id', s.id).single()));
    },

    undoSale: async (saleId) => (await q(sb.rpc('undo_sale', { sale_id: saleId }))) as string,

    listSales: async (gymId, day) => {
      const [y, m, d] = day.split('-').map(Number);
      return (await q(sb.from('sales').select('*, sale_items(*)').eq('gym_id', gymId)
        .gte('sold_at', new Date(y, m - 1, d).toISOString()).lt('sold_at', new Date(y, m - 1, d + 1).toISOString())
        .order('sold_at', { ascending: false }))).map(toSale);
    },

    shopReport: async (_gymId, month, branchId) =>
      (await q(sb.rpc('shop_report', { month: `${month}-01`, branch: branchId ?? undefined }))) as unknown as ShopReport,

    // ---------- Membership types ----------
    listMembershipTypes: async (gymId) =>
      (await q(sb.from('membership_types').select('*').eq('gym_id', gymId).order('active', { ascending: false }).order('created_at')))
        .map(toMembershipType),

    saveMembershipType: async (gymId, input, typeId) => {
      const prices = [...input.prices].sort((a, b) => a.months - b.months);
      const row = { name: input.name.trim(), note: input.note.trim() || null, prices: json(prices) };
      try {
        return toMembershipType(await q(typeId
          ? sb.from('membership_types').update({ ...row, ...(input.active === undefined ? {} : { active: input.active }) }).eq('id', typeId).select().single()
          : sb.from('membership_types').insert({ ...row, gym_id: gymId }).select().single()));
      } catch (e) {
        // The only unique rule on types is the name (see toAppError: 23505).
        throw e instanceof AppError && e.message === 'errors.phoneTaken' ? new AppError('errors.typeNameTaken') : e;
      }
    },

    removeMembershipType: async (typeId) =>
      (await q(sb.rpc('remove_membership_type', { type_id: typeId }))) as 'deleted' | 'archived',

    membershipTypeReport: async (_gymId, month, branchId) => {
      const rows = (await q(sb.rpc('membership_type_report', { month: `${month}-01`, branch: branchId ?? undefined }))) as unknown as
        { type_id: string | null; name: string | null; payments: number; members: number; amount: number }[];
      return rows.map((r): TypeReportRow => ({ typeId: r.type_id, name: r.name, payments: r.payments, members: r.members, amount: r.amount }));
    },

    // ---------- Bring a friend ----------
    setReferrer: async (memberId, referrerId) =>
      toUser(await q(sb.rpc('set_referrer', { member: memberId, referrer: referrerId as string }).single())), // null clears it

    myReferrals: async () => {
      const r = (await q(sb.rpc('my_referrals'))) as unknown as {
        code: string; join_code: string; days: number; earned: number;
        friends: { name: string; joined_at: string; days: number | null }[];
      };
      return {
        code: r.code, joinCode: r.join_code, days: r.days, earned: r.earned,
        friends: r.friends.map((f) => ({ name: f.name, joinedAt: f.joined_at, days: f.days })),
      };
    },

    referralReport: async (_gymId, month) => {
      const r = (await q(sb.rpc('referral_report', { month: `${month}-01` }))) as unknown as {
        joined: number; rewards: number; days: number; top: { member_id: string; name: string; friends: number }[];
      };
      return { ...r, top: r.top.map((x) => ({ memberId: x.member_id, name: x.name, friends: x.friends })) };
    },

    // ---------- Personal training ----------
    listPtPackages: async (gymId) =>
      (await q(sb.from('pt_packages').select('*').eq('gym_id', gymId).order('created_at'))).map(toPtPackage),

    savePtPackage: async (gymId, input, packageId) => {
      const row = { name: input.name.trim(), sessions: input.sessions, price: input.price, days: input.days ?? null };
      return toPtPackage(await q(packageId
        ? sb.from('pt_packages').update(row).eq('id', packageId).select().single()
        : sb.from('pt_packages').insert({ ...row, gym_id: gymId }).select().single()));
    },

    deletePtPackage: async (packageId) => deleted(sb.from('pt_packages').delete().eq('id', packageId).select('id'), packageId),

    listPtPacks: async (memberId) =>
      (await q(sb.from('pt_packs').select('*').eq('member_id', memberId).order('created_at', { ascending: false }))).map(toPtPack),

    listPtSessions: async (memberId) =>
      (await q(sb.from('pt_sessions').select('*').eq('member_id', memberId).order('at', { ascending: false }).limit(100))).map(toPtSession),

    sellPtPack: async (memberId, input) => {
      const proof = input.proof ? await uploadPhoto(input.proof, 'payments') : undefined;
      try {
        return toPtPack(await q(sb.rpc('sell_pt_pack', {
          member_id: memberId, pt_package: input.packageId, method: input.method, coach: input.coach ?? '', amount: input.amount,
          proof, transaction_no: input.transactionNo, allow_repeat: input.allowRepeat, at_branch: input.branchId ?? undefined,
        }).single()));
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    tickPtSession: async (packId, coach, desk) =>
      toPtPack(await q(sb.rpc('use_pt_session', { pack: packId, coach, request_id: desk?.requestId, happened_at: desk?.at }).single())),

    undoPtSession: async (sessionId) => toPtPack(await q(sb.rpc('undo_pt_session', { session_id: sessionId }).single())),

    ptReport: async (_gymId, month) => (await q(sb.rpc('pt_report', { month: `${month}-01` }))) as unknown as PtReport,

    // ---------- Renewal reminders ----------
    // The last 60 days are enough to show who was chased recently.
    listReminders: async (gymId) =>
      (await q(sb.from('reminders').select('*').eq('gym_id', gymId)
        .gte('created_at', new Date(Date.now() - 60 * 86_400_000).toISOString())
        .order('created_at', { ascending: false }))).map(toReminder),

    logReminder: async (memberId, channel, _userId, kind = 'renewal') =>
      toReminder(await q(sb.rpc('log_reminder', { member_id: memberId, channel, kind }).single())),

    // ---------- Staff attendance and salary ----------
    getStaffPay: async (staffId) => {
      const r = (await qMaybe(sb.from('staff_pay').select('*').eq('staff_id', staffId).maybeSingle())) as Row<'staff_pay'> | null;
      return r ? { staffId: r.staff_id, salary: r.salary, shiftStart: hhmm(r.shift_start) } : null;
    },

    setStaffPay: async (staffId, salary, shiftStart) => {
      const r = (await q(sb.rpc('set_staff_pay', { staff: staffId, salary: salary as number, shift_start: shiftStart as string }))) as unknown as Row<'staff_pay'>;
      return { staffId: r.staff_id, salary: r.salary, shiftStart: hhmm(r.shift_start) };
    },

    listStaffShifts: async (staffId, month) => {
      // Shifts are counted by the gym's day (Yangon, +06:30), like the database.
      const [y, mo] = month.split('-').map(Number);
      const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
      const from = `${month}-01T00:00:00+06:30`;
      const to = `${next}-01T00:00:00+06:30`;
      const rows: Row<'staff_shifts'>[] = await q(sb.from('staff_shifts').select('*').eq('staff_id', staffId)
        .or(`clock_out.is.null,and(clock_in.gte.${from},clock_in.lt.${to})`).order('clock_in', { ascending: false }));
      return rows.map(toShift);
    },

    clockIn: async (_userId, code) => toShift(await q(sb.rpc('clock_in', { code }).single())),
    clockOut: async () => toShift(await q(sb.rpc('clock_out').single())),

    staffMonth: async (_gymId, month) => {
      const rows = (await q(sb.rpc('staff_month', { month: `${month}-01` }))) as unknown as {
        staff_id: string; name: string; branch_id: string | null; salary: number | null; shift_start: string | null;
        days: number; minutes: number; late_days: number; on_shift: boolean; paid: { amount: number; paid_at: string } | null;
      }[];
      return rows.map((r): StaffMonthRow => ({
        staffId: r.staff_id, name: r.name, branchId: r.branch_id, salary: r.salary, shiftStart: r.shift_start, days: r.days,
        minutes: r.minutes, lateDays: r.late_days, onShift: r.on_shift, paid: r.paid && { amount: r.paid.amount, paidAt: r.paid.paid_at },
      }));
    },

    paySalary: async (staffId, month, amount) =>
      toSalaryPayment(await q(sb.rpc('pay_salary', { staff: staffId, month: `${month}-01`, amount }).single())),

    // ---------- Day passes ----------
    setDayPassOptions: async (_gymId, options) =>
      toGym(await q(sb.rpc('set_day_pass_options', { options: options as unknown as Json }).single())),

    listDayPasses: async (gymId) => {
      const since = todayKey(addDays(new Date(), -30));
      return (await q(sb.from('day_passes').select('*, day_pass_visits(at)').eq('gym_id', gymId).gte('last_day', since)
        .order('created_at', { ascending: false }))).map(toDayPass);
    },

    sellDayPass: async (_gymId, _userId, input, desk = {}) => {
      const r = (await q(sb.rpc('sell_day_pass', {
        pass: input.pass, name: input.name, phone: input.phone, method: input.method,
        at_branch: input.branchId ?? undefined, request_id: desk.requestId, happened_at: desk.at,
      }))) as unknown as Row<'day_passes'>;
      return toDayPass({ ...r, day_pass_visits: [{ at: r.created_at }] });
    },

    useDayPass: async (passId, _userId, branchId, desk = {}) => {
      const r = (await q(sb.rpc('use_day_pass', {
        pass_id: passId, at_branch: branchId ?? undefined, request_id: desk.requestId, happened_at: desk.at,
      }))) as unknown as Row<'day_passes'>;
      return toDayPass(r);
    },

    dayPassReport: async (_gymId, month, branchId) => {
      const r = (await q(sb.rpc('day_pass_report', { month: `${month}-01`, branch: branchId ?? undefined }))) as unknown as {
        sold: number; income: number; visits: number; visitors: number; joined: number; by_pass: { pass: string; sold: number; amount: number }[];
      };
      return { sold: r.sold, income: r.income, visits: r.visits, visitors: r.visitors, joined: r.joined, byPass: r.by_pass };
    },

    // ---------- Birthdays and milestones ----------
    setBirthdayGift: async (_gymId, days) => toGym(await q(sb.rpc('set_birthday_gift', { days }).single())),

    listCelebrations: async () =>
      (await q(sb.rpc('list_celebrations'))).map((r) => ({
        memberId: r.member_id, kind: r.kind as OccasionKind, value: r.value, onDate: r.on_date, greetedAt: r.greeted_at,
        greetedBy: r.greeted_by, channel: r.channel as Celebration['channel'], giftDays: r.gift_days,
      })),

    celebrate: async (memberId, input) => {
      const r = (await q(sb.rpc('celebrate', {
        member_id: memberId, kind: input.kind, value: input.value, channel: input.channel, gift: !!input.gift,
      }).single())) as Row<'celebrations'>;
      return {
        id: r.id, gymId: r.gym_id, memberId: r.member_id, kind: r.kind as OccasionKind, value: r.value, onDate: r.on_date,
        channel: r.channel as CelebrationLog['channel'], giftDays: r.gift_days, sentBy: r.sent_by ?? '', createdAt: r.created_at,
      };
    },

    // ---------- Paying in parts ----------
    setAllowOwing: async (_gymId, allow) => toGym(await q(sb.rpc('set_allow_owing', { allow }).single())),

    payOwed: async (paymentId, input) => {
      const proof = input.proof ? await uploadPhoto(input.proof, 'payments') : undefined;
      try {
        return await q(sb.rpc('pay_owed', {
          payment_id: paymentId, amount: input.amount, method: input.method, proof, transaction_no: input.transactionNo,
          allow_repeat: input.allowRepeat, at_branch: input.branchId ?? undefined, request_id: input.requestId, happened_at: input.at,
        }));
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    // ---------- Lockers ----------
    setLockerPrice: async (_gymId, price) => toGym(await q(sb.rpc('set_locker_price', { price }).single())),

    listLockers: async (gymId) => (await q(sb.from('lockers').select('*').eq('gym_id', gymId))).map(toLocker),

    listLockerRentals: async (gymId, memberId) => {
      let query = sb.from('locker_rentals').select('*').eq('gym_id', gymId).is('ended_at', null).gte('until', todayKey());
      if (memberId) query = query.eq('member_id', memberId);
      return (await q(query.order('until'))).map(toLockerRental);
    },

    addLockers: async (_gymId, numbers, branchId) => q(sb.rpc('add_lockers', { numbers, at_branch: branchId ?? undefined })),

    removeLocker: async (lockerId) => q(sb.rpc('remove_locker', { locker_id: lockerId })),

    rentLocker: async (lockerId, memberId, input) =>
      toLockerRental((await q(sb.rpc('rent_locker', {
        locker_id: lockerId, member_id: memberId, months: input.months, amount: input.amount, method: input.method,
        transaction_no: input.transactionNo, allow_repeat: input.allowRepeat, request_id: input.requestId, happened_at: input.at,
      }).single())) as Row<'locker_rentals'>),

    endLockerRental: async (rentalId) =>
      toLockerRental((await q(sb.rpc('end_locker_rental', { rental_id: rentalId }).single())) as Row<'locker_rentals'>),

    // ---------- Family memberships ----------
    setFamilyPricing: async (_gymId, prices) =>
      toGym(await q(sb.rpc('set_family_pricing', { prices: prices as unknown as Json }).single())),

    listFamilies: async (gymId) =>
      (await q(sb.from('families').select('*').eq('gym_id', gymId))).map((r) => ({
        id: r.id, gymId: r.gym_id, name: r.name, payerId: r.payer_id, createdAt: r.created_at,
      })),

    saveFamily: async (_gymId, input) => {
      const r = (await q(sb.rpc('save_family', {
        family_id: input.id as string, name: input.name, member_ids: input.memberIds, payer_id: input.payerId, // null id: a new family
      }).single())) as Row<'families'>;
      return { id: r.id, gymId: r.gym_id, name: r.name, payerId: r.payer_id, createdAt: r.created_at };
    },

    deleteFamily: async (familyId) => q(sb.rpc('delete_family', { family_id: familyId })),

    renewFamily: async (familyId, input) => {
      const proof = input.proof ? await uploadPhoto(input.proof, 'payments') : undefined;
      try {
        return toPayment((await q(sb.rpc('renew_family', {
          family_id: familyId, months: input.months, amount: input.amount, method: input.method, proof,
          transaction_no: input.transactionNo, allow_repeat: input.allowRepeat, at_branch: input.branchId ?? undefined,
          request_id: input.requestId, happened_at: input.at, owed: input.owed ?? 0,
        }).single())) as Row<'payments'>);
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    myFamily: async () =>
      (await q(sb.rpc('my_family'))).map((r) => ({ familyName: r.family_name, name: r.name, payer: r.payer, me: r.me })),

    // ---------- Equipment and repairs ----------
    listEquipment: async (gymId) => (await q(sb.from('equipment').select('*').eq('gym_id', gymId))).map(toEquipment),

    listRepairs: async (gymId) =>
      (await q(sb.from('equipment_repairs').select('*').eq('gym_id', gymId).order('day', { ascending: false }))).map((r): EquipmentRepair => ({
        id: r.id, gymId: r.gym_id, equipmentId: r.equipment_id, kind: r.kind as EquipmentRepair['kind'], cost: r.cost, note: r.note,
        problem: r.problem, day: r.day, expenseId: r.expense_id, doneBy: r.done_by, createdAt: r.created_at,
      })),

    saveEquipment: async (_gymId, input) =>
      toEquipment((await q(sb.rpc('save_equipment', {
        equipment_id: input.id as string, name: input.name, area: input.area, // null id: a new machine
        service_months: input.serviceMonths as number, at_branch: input.branchId ?? undefined,
      }).single())) as Row<'equipment'>),

    removeEquipment: async (equipmentId) => q(sb.rpc('remove_equipment', { equipment_id: equipmentId })),

    reportBroken: async (equipmentId, note) =>
      toEquipment((await q(sb.rpc('report_broken', { equipment_id: equipmentId, note }).single())) as Row<'equipment'>),

    logRepair: async (equipmentId, input) =>
      toEquipment((await q(sb.rpc('log_repair', {
        equipment_id: equipmentId, kind: input.kind, cost: input.cost, note: input.note,
      }).single())) as Row<'equipment'>),

    // ---------- Win back ----------
    setComebackOffer: async (_gymId, offer) =>
      toGym(await q(sb.rpc('set_comeback_offer', {
        kind: offer?.kind as string, value: offer?.value as number, until: offer?.until as string, // nulls turn it off
      }).single())),

    logWinback: async (memberIds, channel) => q(sb.rpc('log_winback', { member_ids: memberIds, channel })),

    winbackReport: async (_gymId, month) => {
      const r = (await q(sb.rpc('winback_report', { month: `${month}-01` }))) as unknown as
        { messaged: number; came_back: number; amount: number; offers: number };
      return { messaged: r.messaged, cameBack: r.came_back, amount: r.amount, offers: r.offers };
    },

    // ---------- Not coming lately ----------
    listMissing: async () =>
      (await q(sb.rpc('missing_members'))).map((r): MissingMember => ({ memberId: r.member_id, lastVisit: r.last_visit, days: r.days })),

    logMissing: async (memberIds, channel) => q(sb.rpc('log_missing', { member_ids: memberIds, channel })),

    missingReport: async (_gymId, month) => {
      const r = (await q(sb.rpc('missing_report', { month: `${month}-01` }))) as unknown as { messaged: number; came_back: number };
      return { messaged: r.messaged, cameBack: r.came_back } satisfies MissingReport;
    },

    setMissingDays: async (_gymId, days) => toGym(await q(sb.rpc('set_missing_days', { days }).single())),

    // ---------- Staff ----------
    listStaff: async (gymId) =>
      (await q(sb.from('profiles').select('*').eq('gym_id', gymId).eq('role', 'staff').order('name'))).map(toUser),

    addStaff: async (_gymId, input) => {
      const staff = toUser(await q(sb.rpc('add_staff', { staff_name: input.name.trim(), staff_phone: input.phone.trim() }).single()));
      return input.branchId && input.branchId !== staff.branchId ? api.setHomeBranch(staff.id, input.branchId) : staff;
    },

    // ---------- Branches ----------
    listBranches: async (gymId) =>
      (await q(sb.from('branches').select('*').eq('gym_id', gymId).order('created_at').order('id'))).map(toBranch),

    addBranch: async (_gymId, input) =>
      toBranch(await q(sb.rpc('add_branch', { name: input.name, address: input.address, phone: input.phone }).single())),

    updateBranch: async (branchId, input) =>
      toBranch(await q(sb.rpc('update_branch', { branch: branchId, name: input.name, address: input.address, phone: input.phone }).single())),

    removeBranch: async (branchId, moveTo) => q(sb.rpc('remove_branch', { branch: branchId, move_to: moveTo })),

    setHomeBranch: async (userId, branchId) =>
      toUser(await q(sb.from('profiles').update({ branch_id: branchId }).eq('id', userId).select().single())),

    removeStaff: async (staffId) => q(sb.rpc('remove_staff', { staff_id: staffId })),

    // ---------- Members ----------
    listMembers: async (gymId) =>
      (await q(sb.from('profiles').select('*').eq('gym_id', gymId).eq('role', 'member').order('name'))).map(toUser),

    listGymUsers: async () => {
      const rows = await q(sb.rpc('list_gym_people'));
      const path = (avatar: string | null) => (avatar?.startsWith('photo:') ? avatar.slice(6) : null);
      const url = await signedUrls(rows.map((r) => path(r.avatar)));
      return rows.map((r): GymPerson => ({
        id: r.id, name: r.name, role: r.role, avatar: r.avatar ?? undefined, photoUrl: url(path(r.avatar)),
      }));
    },

    setAvatar: async (profileId, choice, _userId) => {
      const before = (await q(sb.from('profiles').select('avatar').eq('id', profileId).single()) as { avatar: string | null }).avatar;
      let value: string | null = null;
      if (choice?.kind === 'face') value = faceValue(choice.id, choice.color);
      if (choice?.kind === 'photo') value = `photo:${await uploadPhoto(choice.photo, 'avatar')}`;
      try {
        await q(sb.from('profiles').update({ avatar: value }).eq('id', profileId).select('id').single());
      } catch (e) {
        if (value?.startsWith('photo:')) removePhoto(value.slice(6));
        throw e;
      }
      // The old photo is not needed any more.
      if (before?.startsWith('photo:') && before !== value) removePhoto(before.slice(6));
      return value;
    },

    addMember: async (gymId, input) =>
      toUser(await q(sb.from('profiles').insert({
        gym_id: gymId, role: 'member', name: input.name.trim(), phone: input.phone.trim(),
        // Without one, the database picks the front desk's branch, or the first.
        ...(input.branchId ? { branch_id: input.branchId } : {}),
        ...(input.referredBy ? { referred_by: input.referredBy } : {}),
      }).select().single())),

    importMembers: async (_gymId, members) => q(sb.rpc('import_members', { members: json(members) })),

    updateMember: async (memberId, patch) =>
      toUser(await q(sb.from('profiles').update({
        name: patch.name, phone: patch.phone,
        // Cleared fields come in as undefined and must be stored as null, not skipped.
        ...('goal' in patch ? { goal: patch.goal || null } : {}),
        ...('goalWeightKg' in patch ? { goal_weight_kg: patch.goalWeightKg ?? null } : {}),
        ...('heightCm' in patch ? { height_cm: patch.heightCm ?? null } : {}),
        ...('birthMonth' in patch ? { birth_month: patch.birthMonth ?? null, birth_day: patch.birthDay ?? null } : {}),
        ...('hideFromLeaderboard' in patch ? { hide_from_leaderboard: !!patch.hideFromLeaderboard } : {}),
      }).eq('id', memberId).select().single())),

    unlinkApp: async (memberId) =>
      toUser(await q(sb.rpc('unlink_member_account', { member_id: memberId }).single())),

    resetStaffPassword: async (staffId) => q(sb.rpc('reset_staff_password', { staff_id: staffId })),

    resetMemberPassword: async (memberId) => q(sb.rpc('reset_member_password', { member_id: memberId })),

    changePassword: async (_userId, password) => {
      if (password.length < 8) throw new AppError('errors.weakPassword');
      const res = await sb.auth.updateUser({ password }).catch((e: Error) => { throw toAppError(e); });
      if (res.error) throw toAppError(res.error);
      return toUser(await q(sb.rpc('password_changed').single()));
    },

    pauseMembership: async (memberId, days, reason) =>
      toUser(await q(sb.rpc('pause_membership', { member_id: memberId, days, reason }).single())),

    resumeMembership: async (memberId) => toUser(await q(sb.rpc('resume_membership', { member_id: memberId }).single())),

    listPauses: async (memberId) =>
      (await q(sb.from('membership_pauses').select('*').eq('member_id', memberId).order('starts', { ascending: false })))
        .map((r) => ({
          id: r.id, memberId: r.member_id, starts: r.starts, ends: r.ends, days: r.days, reason: r.reason,
          resumedOn: r.resumed_on, createdAt: r.created_at,
        })),

    listChallenges: async (gymId) =>
      (await q(sb.from('challenges').select('*').eq('gym_id', gymId).order('starts', { ascending: false }))).map(toChallenge),

    listBadges: async () =>
      (await q(sb.from('challenge_badges').select('challenge_id, member_id, earned_at')))
        .map((r) => ({ challengeId: r.challenge_id, memberId: r.member_id, earnedAt: r.earned_at })),

    addChallenge: async (_gymId, input) =>
      toChallenge((await q(sb.rpc('add_challenge', { ...input }).single())) as Row<'challenges'>),

    removeChallenge: async (challengeId) => q(sb.rpc('remove_challenge', { challenge_id: challengeId })),

    // ---------- Who did what ----------
    listActivity: async (gymId, month) => {
      const [y, m] = month.split('-').map(Number);
      return (await q(sb.from('activity_log').select('*').eq('gym_id', gymId)
        .gte('at', new Date(y, m - 1, 1).toISOString()).lt('at', new Date(y, m, 1).toISOString())
        .order('at', { ascending: false }).limit(2000))).map(toActivity);
    },

    listDiscounts: async (gymId) =>
      (await q(sb.from('discounts').select('*').eq('gym_id', gymId).order('ends', { ascending: false }))).map(toDiscount),

    saveDiscount: async (_gymId, input) =>
      toDiscount((await q(sb.rpc('save_discount', {
        discount_id: input.id ?? (null as unknown as string), name: input.name, code: input.code, kind: input.kind, value: input.value,
        starts: input.starts, ends: input.ends, max_uses: input.maxUses ?? undefined,
      }).single())) as Row<'discounts'>),

    stopDiscount: async (discountId) => (await q(sb.rpc('stop_discount', { discount_id: discountId }))) as 'deleted' | 'stopped',

    checkDiscountCode: async (_gymId, code) => {
      const d = (await q(sb.rpc('check_discount_code', { code }))) as { id: string; name: string; code: string; kind: DiscountKind; value: number; ends: string };
      return d;
    },

    discountStats: async () =>
      (await q(sb.rpc('discount_stats'))).map((r): DiscountStat => ({ discountId: r.discount_id, uses: r.uses, given: Number(r.given) })),

    listGuestPasses: async (gymId) =>
      (await q(sb.from('guest_passes').select('*').eq('gym_id', gymId).order('created_at', { ascending: false }))).map(toGuestPass),

    setGuestPasses: async (_gymId, perMonth) => toGym(await q(sb.rpc('set_guest_passes', { per_month: perMonth }).single())),

    inviteGuest: async (_gymId, input) =>
      toGuestPass((await q(sb.rpc('invite_guest', { name: input.name, phone: input.phone }).single())) as Row<'guest_passes'>),

    cancelGuest: async (passId) => q(sb.rpc('cancel_guest', { pass_id: passId })),

    useGuest: async (passId, _userId, branchId) =>
      toGuestPass((await q(sb.rpc('use_guest', { pass_id: passId, at_branch: branchId ?? undefined }).single())) as Row<'guest_passes'>),

    gymBusy: async (_gymId, _userId, branchId) =>
      (await q(sb.rpc('gym_busy', { at_branch: branchId ?? undefined }))) as unknown as BusyNow | null,

    setShowBusy: async (_gymId, show) => toGym(await q(sb.rpc('set_show_busy', { show }).single())),

    myFeedback: async (userId) =>
      (await q(sb.from('feedback').select('*').eq('member_id', userId).order('created_at', { ascending: false })))
        .map((r) => toFeedback({ ...r, member_name: null })),

    gymFeedback: async () => (await q(sb.rpc('gym_feedback'))).map(toFeedback),

    sendFeedback: async (input) =>
      toFeedback({ ...((await q(sb.rpc('send_feedback', { ...input, rating: input.rating as number }).single())) as Row<'feedback'>), member_name: null }),

    replyFeedback: async (feedbackId, reply) => q(sb.rpc('reply_feedback', { feedback_id: feedbackId, reply })),

    listLeads: async (gymId) =>
      (await q(sb.from('leads').select('*').eq('gym_id', gymId).order('created_at', { ascending: false }))).map(toLead),

    saveLead: async (_gymId, input) =>
      toLead((await q(sb.rpc('save_lead', {
        lead_id: input.id as string, name: input.name, phone: input.phone, source: input.source, note: input.note, // null id: a new lead
        follow_up: input.followUp as string, at_branch: input.branchId ?? undefined,
      }).single())) as Row<'leads'>),

    setLeadStatus: async (leadId, status, followUp) =>
      toLead((await q(sb.rpc('set_lead_status', { lead_id: leadId, status, follow_up: followUp as string }).single())) as Row<'leads'>),

    removeLead: async (leadId) => q(sb.rpc('remove_lead', { lead_id: leadId })),

    listClosures: async (gymId) =>
      (await q(sb.from('gym_closures').select('*, closure_extensions(member_id, days)').eq('gym_id', gymId).order('starts', { ascending: false })))
        .map(toClosure),

    addClosure: async (_gymId, input) =>
      toClosure({ ...(await q(sb.rpc('add_closure', { ...input }).single())) as Row<'gym_closures'>, closure_extensions: [] }),

    removeClosure: async (closureId) => q(sb.rpc('remove_closure', { closure_id: closureId })),

    removeMember: async (memberId) => deleted(sb.from('profiles').delete().eq('id', memberId).select('id'), memberId),

    renewMembership: async (memberId, input) => {
      const proof = input.proof ? await uploadPhoto(input.proof, 'payments') : undefined;
      try {
        return toUser(await q(sb.rpc('renew_membership', {
          member_id: memberId, months: input.months, amount: input.amount, method: input.method, proof,
          transaction_no: input.transactionNo, allow_repeat: input.allowRepeat, at_branch: input.branchId ?? undefined,
          request_id: input.requestId, happened_at: input.at, membership_type: input.typeId ?? undefined, comeback: input.comeback,
          owed: input.owed, discount: input.discountId ?? undefined, discount_off: input.discountOff,
        }).single()));
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    listPayments: async (gymId, memberId) => {
      let req = sb.from('payments').select('*').eq('gym_id', gymId);
      if (memberId) req = req.eq('member_id', memberId);
      return (await q(req.order('paid_at', { ascending: false }))).map(toPayment);
    },

    setPaymentProof: async (paymentId, photo) => {
      const proof = photo ? await uploadPhoto(photo, 'payments') : null;
      try {
        // The generated types do not know that this argument may be null.
        removePhoto(await qMaybe(sb.rpc('set_payment_proof', { payment_id: paymentId, proof: proof as string })));
        return paymentId;
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    listPaymentsByNumber: async (gymId, method, transactionNo) =>
      (await q(sb.from('payments').select('*').eq('gym_id', gymId).eq('method', method)
        .eq('transaction_no', cleanTransactionNo(transactionNo)))).map(toPayment),

    setTransactionNo: async (paymentId, transactionNo, allowRepeat) =>
      q(sb.rpc('set_transaction_no', { payment_id: paymentId, transaction_no: transactionNo ?? '', allow_repeat: allowRepeat })),

    // ---------- Gymo subscription ----------
    listSubscriptionPlans: async () =>
      (await q(sb.from('subscription_plans').select('*').order('sort')))
        .map((r) => ({ id: r.id as PlanId, price: r.price, memberLimit: r.member_limit })),

    listPayTo: async () =>
      (await q(sb.from('gymo_pay_to').select('*'))).map((r) => ({ method: r.method, accountName: r.account_name, accountNo: r.account_no })),

    // ---------- Renewing in the app ----------
    listGymPayTo: async (gymId) =>
      (await q(sb.from('gym_pay_to').select('*').eq('gym_id', gymId).order('method')))
        .map((r): PayTo => ({ method: r.method, accountName: r.account_name, accountNo: r.account_no })),

    setGymPayTo: async (gymId, accounts) => {
      const rows = accounts.filter((a) => a.method !== 'cash')
        .map((a) => ({ gym_id: gymId, method: a.method, account_name: a.accountName.trim(), account_no: a.accountNo.trim() }));
      if (rows.some((r) => !r.account_name || r.account_no.length < 3)) throw new AppError('errors.required');
      const keep = rows.map((r) => r.method);
      let gone = sb.from('gym_pay_to').delete().eq('gym_id', gymId);
      if (keep.length) gone = gone.not('method', 'in', `(${keep.join(',')})`);
      await qMaybe(gone);
      if (rows.length) await qMaybe(sb.from('gym_pay_to').upsert(rows, { onConflict: 'gym_id,method' }));
      return accounts.filter((a) => a.method !== 'cash');
    },

    // The server shows members their own requests and the front desk everyone's.
    listRenewalRequests: async (gymId, memberId) => {
      let req = sb.from('renewal_requests').select('*').eq('gym_id', gymId);
      if (memberId) req = req.eq('member_id', memberId);
      return (await q(req.order('created_at', { ascending: false }))).map(toRenewal);
    },

    requestRenewal: async (_memberId, input) => {
      if (!input.proof) throw new AppError('errors.proofRequired');
      const proof = await uploadPhoto(input.proof, 'payments');
      try {
        return toRenewal(await q(sb.rpc('request_renewal', {
          months: input.months, method: input.method, proof, transaction_no: input.transactionNo,
          membership_type: input.typeId ?? undefined, discount_code: input.discountCode || undefined,
        }).single()));
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    cancelRenewal: async (requestId) => await q(sb.rpc('cancel_renewal', { request_id: requestId })),

    approveRenewal: async (requestId, branchId) =>
      toUser(await q(sb.rpc('approve_renewal', { request_id: requestId, at_branch: branchId ?? undefined }).single())),

    rejectRenewal: async (requestId, reason) => await q(sb.rpc('reject_renewal', { request_id: requestId, reason })),

    listSubscriptionPayments: async (gymId) =>
      (await q(sb.from('subscription_payments').select('*').eq('gym_id', gymId).order('created_at', { ascending: false }))).map(toSubscriptionPayment),

    requestSubscriptionPayment: async (_gymId, input) => {
      if (!input.proof) throw new AppError('errors.proofRequired');
      const proof = await uploadPhoto(input.proof, 'billing');
      try {
        return toSubscriptionPayment(await q(sb.rpc('request_subscription_payment', {
          plan: input.plan, months: input.months, method: input.method, proof, transaction_no: input.transactionNo,
        }).single()));
      } catch (e) {
        removePhoto(proof);
        throw e;
      }
    },

    cancelSubscriptionPayment: async (paymentId) => q(sb.rpc('cancel_subscription_payment', { payment_id: paymentId })),

    // ---------- Support, and deleting accounts ----------
    registerPushDevice: async (token, platform, lang) => {
      await qMaybe(sb.rpc('register_push_device', { token, platform, lang }));
    },
    unregisterPushDevice: async (token) => {
      await qMaybe(sb.rpc('unregister_push_device', { token }));
    },

    supportPhone: async () => {
      const { data, error } = await sb.from('gymo_support').select('phone').maybeSingle();
      if (error) throw toAppError(error);
      return data?.phone ?? null;
    },

    deleteMyAccount: async (_userId) => {
      const { userId, gymId } = useSession.getState();
      if (!userId || !gymId) throw new AppError('errors.notAllowed');
      await removeFolder(`${gymId}/${userId}`);
      await q(sb.rpc('delete_my_account'));
      await signedOutAfterDeletion();
    },

    deleteMyGym: async (_userId, confirmName) => {
      const { gymId } = useSession.getState();
      if (!gymId) throw new AppError('errors.notAllowed');
      // Check the name and the owner first: the photos cannot come back.
      await q(sb.rpc('delete_my_gym', { confirm_name: confirmName, check_only: true }));
      await removeFolder(gymId);
      await q(sb.rpc('delete_my_gym', { confirm_name: confirmName }));
      await signedOutAfterDeletion();
    },

    proofUrl: async (proof) => {
      const url = (await signedUrls([proof]))(proof);
      if (!url) throw new AppError('errors.photoMissing');
      return url;
    },

    // ---------- Exercises & plans ----------
    listExercises: async (gymId) =>
      (await q(sb.from('exercises').select('*').eq('gym_id', gymId).order('name'))).map(toExercise),

    saveExercise: async (exercise) => {
      const fields = {
        name: exercise.name.trim(), name_my: exercise.nameMy || null, muscle: exercise.muscle,
        video_url: exercise.videoUrl || null, notes: exercise.notes || null,
      };
      const req = exercise.id
        ? sb.from('exercises').update(fields).eq('id', exercise.id)
        : sb.from('exercises').insert({ ...fields, gym_id: exercise.gymId });
      return toExercise(await q(req.select().single()));
    },

    deleteExercise: async (exerciseId) =>
      deleted(sb.from('exercises').delete().eq('id', exerciseId).select('id'), exerciseId),

    listPlans: async (gymId) => (await q(sb.from('plans').select('*').eq('gym_id', gymId).order('created_at'))).map(toPlan),

    getPlan: async (planId) => {
      const row = await qMaybe(sb.from('plans').select('*').eq('id', planId).maybeSingle());
      return row ? toPlan(row) : null;
    },

    savePlan: async (plan) => {
      const fields = { name: plan.name.trim(), level: plan.level, days: json(plan.days) };
      const req = plan.id
        ? sb.from('plans').update(fields).eq('id', plan.id)
        : sb.from('plans').insert({ ...fields, gym_id: plan.gymId });
      return toPlan(await q(req.select().single()));
    },

    deletePlan: async (planId) => deleted(sb.from('plans').delete().eq('id', planId).select('id'), planId),

    assignPlan: async (memberId, planId) =>
      toUser(await q(sb.from('profiles').update({ plan_id: planId, plan_day: 0 }).eq('id', memberId).select().single())),

    // ---------- Workouts ----------
    finishWorkout: async (_memberId, completed, weights = {}) =>
      toUser(await q(sb.rpc('finish_workout', { completed, weights }).single())),

    listWorkoutLogs: async (memberId) =>
      (await q(sb.from('workout_logs').select('*').eq('member_id', memberId).order('done_at', { ascending: false })))
        .map(toWorkoutLog),

    // ---------- Check-ins ----------
    checkIn: async (_memberId, code, device) =>
      toCheckIn(await q(sb.rpc('check_in', { code, device: device ?? undefined }).single())),
    ownerCheckIn: async (memberId, branchId, desk) =>
      toCheckIn(await q(sb.rpc('owner_check_in', {
        member_id: memberId, at_branch: branchId ?? undefined, request_id: desk?.requestId, happened_at: desk?.at,
      }).single())),
    getCheckInCode: async (gymId, branchId) => {
      const branch = branchId ?? (await api.listBranches(gymId))[0]?.id;
      if (!branch) throw new AppError('errors.notFound');
      const r: Row<'gym_checkin_codes'> = await q(sb.from('gym_checkin_codes').select('*').eq('branch_id', branch).single());
      return r.code;
    },
    rotateCheckInCode: async (_gymId, branchId) => q(sb.rpc('rotate_checkin_code', { branch: branchId ?? undefined })),

    getLiveCheckIn: async (_gymId, branchId) => {
      const r = (await q(sb.rpc('live_checkin_code', { branch: branchId ?? undefined }).single())) as unknown as
        { code: string; seconds_left: number; live_only: boolean };
      return { code: r.code, secondsLeft: r.seconds_left, liveOnly: r.live_only } satisfies LiveCheckIn;
    },

    setCheckInLiveOnly: async (_gymId, branchId, liveOnly) =>
      q(sb.rpc('set_checkin_live_only', { branch: branchId as string, live_only: liveOnly })),

    listSharedAccounts: async () =>
      (await q(sb.rpc('shared_accounts'))).map((r): SharedAccount => ({
        memberId: r.member_id, phones: r.phones, lastNew: r.last_new, lastBranch: r.last_branch,
      })),

    phonesAreFine: async (memberId) => q(sb.rpc('phones_are_fine', { member_id: memberId })),

    listMemberCheckIns: async (memberId) =>
      (await q(sb.from('check_ins').select('*').eq('member_id', memberId).order('at', { ascending: false }))).map(toCheckIn),

    memberActivity: async () =>
      (await q(sb.rpc('member_activity'))).map((r) => ({ memberId: r.member_id, lastVisit: r.last_visit, visits30d: r.visits_30d })),

    report: async (_gymId, month, branchId) => {
      const r = (await q(sb.rpc('gym_report', { month: `${month}-01`, branch: branchId ?? undefined }))) as unknown as {
        income: number; income_prev: number; payments: number; new_members: number; visits: number; visitors: number;
        by_method: { method: PaymentMethod; amount: number; count: number }[]; by_day: number[]; by_hour: number[];
      };
      return {
        month, income: r.income, incomePrev: r.income_prev, payments: r.payments, byMethod: r.by_method,
        newMembers: r.new_members, visits: r.visits, visitors: r.visitors, byDay: r.by_day, byHour: r.by_hour,
      };
    },

    leaderboard: async (_gymId, period = 'month') =>
      (await q(sb.rpc('gym_leaderboard', { period }))).map((r) => ({ memberId: r.member_id, name: r.name, visits: r.visits, rank: r.rank })),

    listCheckIns: async (gymId) =>
      (await q(sb.from('check_ins').select('*').eq('gym_id', gymId).order('at', { ascending: false }).limit(1000)))
        .map(toCheckIn),

    // ---------- Body progress ----------
    listBodyLogs: async (memberId) =>
      (await q(sb.from('body_logs').select('*').eq('member_id', memberId).order('date'))).map(toBodyLog),

    addBodyLog: async (log) =>
      toBodyLog(await q(sb.from('body_logs').insert({
        member_id: log.memberId, weight_kg: log.weightKg, waist_cm: log.waistCm ?? null,
      }).select().single())),

    // ---------- Progress photos (private to the member) ----------
    listProgressPhotos: async (memberId) => {
      const rows = await q(sb.from('progress_photos').select('*').eq('member_id', memberId).order('taken_at', { ascending: false }));
      const url = await signedUrls(rows.map((r) => r.photo_path));
      // A photo whose file is missing is left out rather than shown broken.
      return rows.flatMap((r): ProgressPhoto[] => {
        const photo = url(r.photo_path);
        return photo ? [{ id: r.id, memberId: r.member_id, takenAt: r.taken_at, photo }] : [];
      });
    },

    addProgressPhoto: async (input) => {
      const path = await uploadPhoto(input.photo, 'private');
      try {
        const r: Row<'progress_photos'> = await q(sb.from('progress_photos').insert({ member_id: input.memberId, photo_path: path }).select().single());
        return { id: r.id, memberId: r.member_id, takenAt: r.taken_at, photo: input.photo };
      } catch (e) {
        removePhoto(path);
        throw e;
      }
    },

    deleteProgressPhoto: async (photoId) => {
      const rows = await q(sb.from('progress_photos').delete().eq('id', photoId).select('id, photo_path'));
      if (!rows.length) throw new AppError('errors.notAllowed');
      removePhoto(rows[0].photo_path);
      return photoId;
    },

    // ---------- Food ----------
    listFoodLogs: async (memberId, date) => {
      const rows = await q(sb.from('food_logs').select('*').eq('member_id', memberId).eq('date', date).order('created_at'));
      const url = await signedUrls(rows.map((r) => r.photo_path));
      return rows.map((r): FoodLog => ({
        id: r.id, memberId: r.member_id, date: r.date, meal: r.meal, name: r.name,
        kcal: r.kcal ?? undefined, photo: url(r.photo_path),
      }));
    },

    addFoodLog: async (log) => {
      const photoPath = log.photo ? await uploadPhoto(log.photo) : null;
      const r: Row<'food_logs'> = await q(sb.from('food_logs').insert({
        member_id: log.memberId, date: log.date, meal: log.meal, name: log.name.trim(),
        kcal: log.kcal ?? null, photo_path: photoPath,
      }).select().single());
      return { id: r.id, memberId: r.member_id, date: r.date, meal: r.meal, name: r.name, kcal: r.kcal ?? undefined, photo: log.photo };
    },

    deleteFoodLog: async (foodId) => {
      const rows = await q(sb.from('food_logs').delete().eq('id', foodId).select('id, photo_path'));
      if (!rows.length) throw new AppError('errors.notAllowed');
      removePhoto(rows[0].photo_path);
      return foodId;
    },

    // ---------- Community ----------
    listPosts: async (gymId) => {
      const rows = await q(
        sb.from('posts')
          .select('*, post_likes(profile_id), comments(id, author_id, text, created_at)')
          .eq('gym_id', gymId)
          .order('created_at', { ascending: false })
          .order('created_at', { referencedTable: 'comments' })
          .limit(100),
      );
      const url = await signedUrls(rows.map((r) => r.photo_path));
      return rows.map((r): Post => ({
        id: r.id, gymId: r.gym_id, authorId: r.author_id, kind: r.kind, text: r.text, photo: url(r.photo_path),
        createdAt: r.created_at,
        likes: r.post_likes.map((l) => l.profile_id),
        comments: r.comments.map((c) => ({ id: c.id, authorId: c.author_id, text: c.text, createdAt: c.created_at })),
      }));
    },

    createPost: async (input) => {
      const photoPath = input.photo ? await uploadPhoto(input.photo) : null;
      const r: Row<'posts'> = await q(sb.from('posts').insert({
        gym_id: input.gymId, author_id: input.authorId, kind: input.kind, text: input.text.trim(), photo_path: photoPath,
      }).select().single());
      return {
        id: r.id, gymId: r.gym_id, authorId: r.author_id, kind: r.kind, text: r.text, photo: input.photo,
        createdAt: r.created_at, likes: [], comments: [],
      };
    },

    toggleLike: async (postId) => {
      await q(sb.rpc('toggle_like', { post_id: postId }));
      return postId;
    },

    addComment: async (postId, authorId, text) => {
      await q(sb.from('comments').insert({ post_id: postId, author_id: authorId, text: text.trim() }).select('id').single());
      return postId;
    },

    deleteComment: async (_postId, commentId) =>
      deleted(sb.from('comments').delete().eq('id', commentId).select('id'), commentId),

    deletePost: async (postId) => {
      const rows = await q(sb.from('posts').delete().eq('id', postId).select('id, photo_path'));
      if (!rows.length) throw new AppError('errors.notAllowed');
      removePhoto(rows[0].photo_path);
      return postId;
    },

    // ---------- Announcements ----------
    // Row level security shows each person the announcements for them.
    listAnnouncements: async (gymId, _role) =>
      (await q(sb.from('announcements').select('*').eq('gym_id', gymId).order('created_at', { ascending: false })))
        .map(toAnnouncement),

    createAnnouncement: async (input) =>
      toAnnouncement(await q(sb.from('announcements').insert({
        gym_id: input.gymId, title: input.title.trim(), body: input.body.trim(), audience: input.audience ?? 'everyone',
      }).select().single())),

    deleteAnnouncement: async (announcementId) =>
      deleted(sb.from('announcements').delete().eq('id', announcementId).select('id'), announcementId),

    // ---------- Notifications ----------
    listNotifications: async (_userId) =>
      (await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(200))).map(toNotification),

    markNotificationsRead: async (_userId, ids) => q(sb.rpc('mark_notifications_read', ids ? { ids } : {})),
  };
  return api;
}
