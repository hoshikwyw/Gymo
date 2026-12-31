// Domain model for Gymo. These shapes map 1:1 to future Supabase tables.

/** staff: front desk. They use the owner's screens without money, settings or staff management. */
export type Role = 'owner' | 'staff' | 'member';
export type PaymentMethod = 'cash' | 'kbzpay' | 'wavepay' | 'ayapay';
export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio' | 'full';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type PostKind = 'food' | 'progress' | 'goal' | 'general';
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface PricingOption {
  months: number;
  price: number; // MMK
}

export interface Gym {
  id: string;
  name: string;
  joinCode: string;
  phone: string;
  address: string;
  pricing: PricingOption[];
  /** Opening hours, Monday first; null for a closed day. Undefined/null until the owner sets them. */
  hours?: WeekHours | null;
  /** The Gymo plan the gym pays for. See lib/subscription.ts for what the dates mean. */
  plan: PlanId;
  onTrial: boolean;
  paidUntil: string;
  /** Free days a member gets when a friend they brought pays for their first membership; 0 (or missing) = off. */
  referralDays?: number;
  /** The comeback offer for members whose membership ended; null/missing: none. */
  comeback?: ComebackOffer | null;
  /** The passes the front desk sells to walk-in visitors (up to 4); empty/missing: none. */
  dayPasses?: DayPassOption[];
  /** The front desk may renew with part of the price paid now and the rest owed. */
  allowOwing?: boolean;
  /** Whether members see how busy the gym is. Missing in demo data saved before: on. */
  showBusy?: boolean;
  /** After how many days away a paid-up member shows on Home > Not coming lately (5 to 60, default 10). */
  missingDays?: number;
  /** Friends each member may bring a month; 0 or missing: off. */
  guestPasses?: number;
  /** Free days the desk may give a member on their birthday; 0/missing: no gift. */
  birthdayGiftDays?: number;
  /** The monthly rent of a locker; 0/missing: not set. */
  lockerPrice?: number;
  /** Prices for renewing a family together, by how many people and months; empty/missing: none set. */
  familyPricing?: FamilyPrice[];
}

/** A machine at a branch. Out of order while brokenAt is set; serviced every serviceMonths, if set. */
export interface Equipment {
  id: string;
  gymId: string;
  branchId: string | null;
  name: string;
  /** Like "Cardio" or "Weights"; '' when none. */
  area: string;
  serviceMonths: number | null;
  /** yyyy-mm-dd */
  lastService: string | null;
  brokenAt: string | null;
  brokenNote: string | null;
  brokenBy: string | null;
  fixedAt: string | null;
  /** False: taken off by the owner (kept for its repairs). */
  active: boolean;
  createdAt: string;
}
/** A repair or service done. Owner only: it has the cost (a repairs expense when more than 0). */
export interface EquipmentRepair {
  id: string;
  gymId: string;
  equipmentId: string;
  kind: 'repair' | 'service';
  cost: number;
  note: string;
  /** What was wrong (a repair of a machine out of order). */
  problem: string | null;
  /** yyyy-mm-dd */
  day: string;
  expenseId: string | null;
  doneBy: string | null;
  createdAt: string;
}

/** "2 people · 1 month · 90,000 Ks". */
export interface FamilyPrice {
  people: number;
  months: number;
  price: number;
}
/** 2 to 5 members renewed together, paid by one (the payer). Who is in it: User.familyId. */
export interface Family {
  id: string;
  gymId: string;
  name: string;
  payerId: string | null;
  createdAt: string;
}
/** A member's family as they see it on Me. */
export interface MyFamilyRow {
  familyName: string;
  name: string;
  payer: boolean;
  me: boolean;
}

/** A numbered locker at a branch. `active` false: taken off by the owner (kept for its history). */
export interface Locker {
  id: string;
  gymId: string;
  branchId: string | null;
  number: string;
  active: boolean;
  createdAt: string;
}
/** A member renting a locker from `fromDate` to `until` (the last day, yyyy-mm-dd). Extending adds another. */
export interface LockerRental {
  id: string;
  gymId: string;
  lockerId: string;
  memberId: string;
  /** The rent: a payment with lockerMonths. */
  paymentId: string | null;
  fromDate: string;
  until: string;
  /** Taken back before its last day. */
  endedAt: string | null;
  rentedBy: string | null;
  createdAt: string;
  /** Demo only: see DeskOptions. */
  requestId?: string;
}

/** Something to celebrate: a birthday (value: the year), visits (how many) or an anniversary (years). */
export type OccasionKind = 'birthday' | 'visits' | 'anniversary';
/** An occasion around today and, once the desk greeted the member, how and by whom. */
export interface Celebration {
  memberId: string;
  kind: OccasionKind;
  value: number;
  /** The day of the occasion (YYYY-MM-DD). */
  onDate: string;
  greetedAt?: string | null;
  greetedBy?: string | null;
  channel?: 'sms' | 'viber' | 'app' | null;
  giftDays?: number | null;
}
/** Demo only: a greeting sent. */
export interface CelebrationLog {
  id: string;
  gymId: string;
  memberId: string;
  kind: OccasionKind;
  value: number;
  onDate: string;
  channel: 'sms' | 'viber' | 'app';
  giftDays: number;
  sentBy: string;
  createdAt: string;
}

/** A pass for visitors who are not members: "Day pass", 1 visit in 1 day, 5,000 Ks. One visit a day. */
export interface DayPassOption {
  name: string;
  visits: number;
  days: number;
  price: number;
}
/** A pass sold to a visitor. It is also a shop sale (saleId): taking the sale back takes the pass back. */
export interface DayPass {
  id: string;
  gymId: string;
  branchId: string | null;
  saleId: string;
  soldBy: string | null;
  /** The pass's name, visits and price as sold. */
  pass: string;
  visits: number;
  price: number;
  name: string;
  /** '' when the visitor did not give one. */
  phone: string;
  /** The last day it can be used (yyyy-mm-dd). */
  lastDay: string;
  used: number;
  createdAt: string;
  /** When they last came (the sale is the first visit). */
  lastVisitAt: string | null;
  /** Demo only: see DeskOptions. */
  requestId?: string;
}
export interface DayPassVisit {
  id: string;
  passId: string;
  gymId: string;
  branchId: string | null;
  at: string;
  byId: string | null;
  requestId?: string;
}
/** The owner's month of day passes. `joined`: visitors who later became members (same phone). */
export interface DayPassReport {
  sold: number;
  income: number;
  visits: number;
  visitors: number;
  joined: number;
  byPass: { pass: string; sold: number; amount: number }[];
}

/** A percent off, an amount off (Ks) or free days, for a lapsed member who renews by `until` (yyyy-mm-dd). */
export interface ComebackOffer {
  kind: 'percent' | 'amount' | 'days';
  value: number;
  until: string;
}
/** The month's win-back: members messaged, how many renewed within 30 days, what they paid, offers used. */
export interface WinbackReport {
  messaged: number;
  cameBack: number;
  amount: number;
  offers: number;
}

export type PlanId = 'starter' | 'growth' | 'multi';

/**
 * A place to train. Every gym has at least one; a second needs the Multi-branch plan ("multi").
 * A membership works at every branch of the gym.
 */
export interface Branch {
  id: string;
  gymId: string;
  name: string;
  address: string;
  phone: string;
  createdAt: string;
}
export type BranchInput = Pick<Branch, 'name' | 'address' | 'phone'>;

/** A Gymo plan: Ks a month, and how many active members it is meant for (null: no limit). */
export interface SubscriptionPlan { id: PlanId; price: number; memberLimit: number | null }

/** A wallet account: where gyms pay Gymo, or where members pay their gym. */
export interface PayTo { method: PaymentMethod; accountName: string; accountNo: string }

/**
 * A member's renewal sent from the app: paid by wallet, waiting for the front desk to check the
 * screenshot and number against the wallet and confirm it (or turn it down, with a note).
 */
export interface RenewalRequest {
  id: string;
  gymId: string;
  memberId: string;
  months: number;
  amount: number;
  method: PaymentMethod;
  transactionNo: string;
  /** The screenshot. Open it with api.proofUrl(): this is a storage path, not a link. */
  proof: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  /** Why the front desk turned it down. */
  note?: string;
  createdAt: string;
  decidedAt?: string;
  /** The membership type the member chose; null/missing: the gym's standard prices. */
  typeId?: string | null;
  /** The discount taken off, and how much. */
  discountId?: string | null;
  discountOff?: number;
}

/** One time a front-desk staff member was at work: clocked in with the branch's check-in code, then out. */
export interface StaffShift {
  id: string;
  gymId: string;
  staffId: string;
  branchId: string | null;
  clockIn: string;
  /** Null while at work. */
  clockOut: string | null;
  /** Minutes after the shift start, for the first shift of the day. */
  lateMinutes: number;
  /** Left open on an earlier day and closed by the next clock-in: no hours counted. */
  forgot: boolean;
}
/** A staff member's monthly salary and shift start ("06:00", the gym's time). */
export interface StaffPay {
  staffId: string;
  salary: number | null;
  shiftStart: string | null;
}
/** One staff member's month for the owner. */
export interface StaffMonthRow {
  staffId: string;
  name: string;
  branchId: string | null;
  salary: number | null;
  shiftStart: string | null;
  days: number;
  minutes: number;
  lateDays: number;
  onShift: boolean;
  paid: { amount: number; paidAt: string } | null;
}
/** A month's salary the owner paid; it is also an expense. */
export interface SalaryPayment {
  id: string;
  gymId: string;
  staffId: string;
  /** yyyy-mm */
  month: string;
  amount: number;
  expenseId: string;
  createdAt: string;
}

/**
 * A named kind of membership with its own prices: Student, Couple, Morning only. The gym's own
 * prices (Gym.pricing) are the "Standard" type and have no row.
 */
export interface MembershipType {
  id: string;
  gymId: string;
  name: string;
  /** Who it is for: "With a student card". */
  note: string | null;
  prices: PricingOption[];
  /** False: taken off; old payments keep it. */
  active: boolean;
  createdAt: string;
}
export interface MembershipTypeInput { name: string; note: string; prices: PricingOption[]; active?: boolean }
/** One row of the month's membership income by type; typeId null: the standard prices. */
export interface TypeReportRow {
  typeId: string | null;
  name: string | null;
  payments: number;
  members: number;
  amount: number;
}

/** A payment the owner sent to Gymo, waiting for Gymo to confirm it, or done. */
export interface SubscriptionPayment {
  id: string;
  /** Null once the gym was deleted: the payment stays as Gymo's record, with gymName. */
  gymId: string | null;
  gymName?: string;
  plan: PlanId;
  months: number;
  amount: number;
  method: PaymentMethod;
  transactionNo?: string;
  proof: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  /** Why Gymo did not accept it. */
  note?: string;
  createdAt: string;
  decidedAt?: string;
}

/** A gym as the Gymo admin console sees it. */
export interface AdminGym {
  id: string;
  name: string;
  phone: string;
  address: string;
  createdAt: string;
  plan: PlanId;
  onTrial: boolean;
  paidUntil: string;
  ownerName?: string;
  ownerPhone?: string;
  members: number;
  activeMembers: number;
  lastCheckIn?: string;
  /** A payment to Gymo is waiting to be confirmed. */
  pending: boolean;
}

/** A payment to Gymo with its gym, for the admin console. */
export interface AdminPayment extends SubscriptionPayment {
  gymName: string;
  ownerName?: string;
  ownerPhone?: string;
  /** Another payment to Gymo already used this transaction number. */
  sameNumber: boolean;
}

/** Money Gymo confirmed in one month (Myanmar time), for the admin dashboard. month: "YYYY-MM-01". */
export interface AdminIncomeMonth { month: string; amount: number; payments: number }

/** Wall-clock times in the gym's time zone, "HH:MM". */
export interface OpenHours { open: string; close: string }
export type WeekHours = (OpenHours | null)[];

/** A class on the weekly timetable. weekday: 1 = Monday … 7 = Sunday. */
export interface GymClass {
  id: string;
  gymId: string;
  weekday: number;
  startsAt: string; // "HH:MM"
  minutes: number;
  name: string;
  coach: string;
  /** How many people can book it; null or missing: walk-in, nobody books. */
  spots?: number | null;
}
export type ClassInput = Omit<GymClass, 'id' | 'gymId'>;

/** A booking for one session of a class. date: "YYYY-MM-DD", the day of the session. */
export interface ClassBooking {
  id: string;
  gymId: string;
  classId: string;
  date: string;
  memberId: string;
  /** On the waiting list; it goes in order of createdAt. */
  waiting: boolean;
  createdAt: string;
  /** Marked by the front desk or by a check-in: true came, false missed, null not marked yet. */
  attended?: boolean | null;
}

export type ExpenseCategory =
  | 'rent' | 'salary' | 'coach' | 'electricity' | 'fuel' | 'water' | 'equipment' | 'repairs' | 'marketing' | 'stock' | 'other';

/** Money the gym spent. Owner only. */
export interface Expense {
  id: string;
  gymId: string;
  /** Null: the whole gym (shared by its branches). */
  branchId: string | null;
  category: ExpenseCategory;
  amount: number;
  /** yyyy-mm-dd */
  spentOn: string;
  note: string;
  /** The monthly cost it was added from, if any. */
  recurringId: string | null;
  /** Paid out of the cash drawer: the cash close it was entered with. */
  cashCloseId?: string | null;
  createdAt: string;
}
export type ExpenseInput = Pick<Expense, 'branchId' | 'category' | 'amount' | 'spentOn' | 'note'>;

/** A cost that comes every month (rent, salaries): added by itself on `day` of each month. */
export interface RecurringExpense {
  id: string;
  gymId: string;
  branchId: string | null;
  category: ExpenseCategory;
  amount: number;
  note: string;
  /** 1–28 */
  day: number;
  /** First day of the month whose expense was added last. */
  lastMonth: string | null;
}
export type RecurringExpenseInput = Pick<RecurringExpense, 'branchId' | 'category' | 'amount' | 'note' | 'day'>;

/** Income and expenses for the six months up to the chosen one, and its expenses by category. */
export interface ProfitReport {
  months: { month: string; income: number; expenses: number }[];
  byCategory: { category: ExpenseCategory; amount: number }[];
  /** With a branch chosen: what the whole gym spent that month, not split between branches. */
  shared: number;
}

/** Money paid out of the cash drawer during a shift. It is added as an expense. */
export interface PaidOut {
  category: ExpenseCategory;
  amount: number;
  note: string;
}

/** The front desk counting the cash drawer at the end of a shift. */
export interface CashClose {
  id: string;
  gymId: string;
  branchId: string;
  closedBy: string | null;
  /** The last close at this branch, or the start of the day for the first one. */
  openedAt: string;
  closedAt: string;
  /** Left in the drawer by the last close. */
  opening: number;
  /** The cash payments this close took, and how many. */
  cashIn: number;
  payments: number;
  /** The cash shop sales it took, and how many. */
  shopIn: number;
  sales: number;
  paidOut: number;
  /** opening + cashIn + shopIn - paidOut */
  expected: number;
  counted: number;
  /** counted - expected: below 0 is short, above 0 is over. */
  difference: number;
  /** Taken out of the drawer (to the owner or the bank); the rest stays for the next shift. */
  taken: number;
  note: string;
  requestId?: string;
}

export interface CashCloseInput {
  branchId?: string | null;
  counted: number;
  taken: number;
  paidOut: PaidOut[];
  note: string;
  requestId?: string;
}

/** The drawer at a branch since its last close. The money in it only for the owner. */
export interface CashDrawer {
  branchId: string;
  since: string;
  closedBefore: boolean;
  lastBy: string | null;
  /** What the last shift wrote when they closed the cash, for the next one. */
  lastNote?: string | null;
  opening?: number;
  cashIn?: number;
  payments?: number;
  shopIn?: number;
  sales?: number;
}

/** Something the front desk sells: water, a drink, a supplement, towel hire. */
export interface Product {
  id: string;
  gymId: string;
  name: string;
  price: number;
  /** Null: not counted (a service, or something that never runs out). */
  stock: number | null;
  /** Warn the owner when the stock comes down to this. */
  lowAt: number;
  /** False: taken off the shop. */
  active: boolean;
  createdAt: string;
}
/** The stock is only set when a product is added; after that it changes by selling and restocking. */
export type ProductInput = Pick<Product, 'name' | 'price' | 'lowAt'> & { stock?: number | null; active?: boolean };

export interface SaleItem {
  productId: string | null;
  /** The name and price as they were when sold. */
  name: string;
  price: number;
  qty: number;
}
export interface Sale {
  id: string;
  gymId: string;
  branchId: string | null;
  soldBy: string | null;
  method: PaymentMethod;
  total: number;
  soldAt: string;
  items: SaleItem[];
  /** Demo only: see DeskOptions. */
  requestId?: string;
  /** Demo only: the cash close that counted it. */
  cashCloseId?: string | null;
}
export interface SaleLine {
  productId: string;
  qty: number;
}
/** The month's shop sales: the total, how many, and the best sellers. */
export interface ShopReport {
  total: number;
  sales: number;
  products: { name: string; qty: number; amount: number }[];
}

/** Free days given to a member because a friend they brought paid for their first membership. */
export interface ReferralReward {
  id: string;
  gymId: string;
  referrerId: string;
  friendId: string;
  days: number;
  paymentId: string | null;
  createdAt: string;
}
/** What a member sees on Me: their code, the gym's reward, the friends they brought and the days earned. */
export interface MyReferrals {
  code: string;
  joinCode: string;
  days: number;
  /** days: the reward given for this friend, null while they have not paid yet. */
  friends: { name: string; joinedAt: string; days: number | null }[];
  earned: number;
}
/** The month's referrals: friends who joined, rewards given, and who brought the most. */
export interface ReferralReport {
  joined: number;
  rewards: number;
  days: number;
  top: { memberId: string; name: string; friends: number }[];
}

/** A personal training pack the gym sells. */
export interface PtPackage {
  id: string;
  gymId: string;
  name: string;
  sessions: number;
  price: number;
  /** Days to use it from the day it is sold; null: no time limit. */
  days: number | null;
}
export type PtPackageInput = Omit<PtPackage, 'id' | 'gymId'>;

/** A pack sold to a member: a copy of the gym's pack, with the coach and how many sessions are used. */
export interface PtPack {
  id: string;
  gymId: string;
  memberId: string;
  name: string;
  coach: string;
  sessions: number;
  used: number;
  price: number;
  /** Last day it can be used (yyyy-mm-dd); null: no time limit. */
  endsOn: string | null;
  paymentId: string | null;
  createdAt: string;
}

/** One training session ticked off a pack. */
export interface PtSession {
  id: string;
  gymId: string;
  packId: string;
  memberId: string;
  coach: string;
  at: string;
  /** Demo only: see DeskOptions. */
  requestId?: string;
}

/** The owner's personal training numbers for a month. */
export interface PtReport {
  coaches: { coach: string; sessions: number; members: number; packs: number; income: number }[];
  /** Sessions paid for and not yet used, on packs that can still be used. */
  owed: number;
  /** Packs that can still be used. */
  open: number;
}

/** The owner's class numbers for a month: per class, and members who often book and don't come. */
export interface ClassReport {
  classes: { name: string; sessions: number; booked: number; came: number; missed: number; unmarked: number }[];
  missers: { memberId: string; name: string; missed: number; booked: number }[];
}

/** How full one bookable session of the next 7 days is, and the member's own booking. */
export interface ClassSpots {
  classId: string;
  date: string;
  booked: number;
  waiting: number;
  mine: 'booked' | 'waiting' | null;
  /** The member's place in the waiting list (1 = next). */
  place: number | null;
}

export interface User {
  id: string;
  gymId: string;
  role: Role;
  name: string;
  phone: string;
  createdAt: string;
  /** True when the person signs in with the app (false: added by the owner, no account yet). */
  appLinked?: boolean;
  /** Demo only: the member deleted their app account; the gym keeps its record of them. */
  accountDeleted?: boolean;
  /** Set after the front desk reset the password: the person must choose a new one before going on. */
  mustChangePassword?: boolean;
  /** Members and front-desk staff: their home branch. Owners have none. */
  branchId?: string | null;
  // Member-only fields
  membershipEnd?: string | null; // ISO date; null = never paid
  /** Last paused day (yyyy-mm-dd), set while the owner has paused the membership. */
  pausedUntil?: string | null;
  planId?: string | null;
  planDay?: number; // index of the next day to do in the assigned plan
  goal?: string;
  goalWeightKg?: number;
  heightCm?: number;
  /** Members: their invite code for friends (missing in demo data saved before referrals). */
  referralCode?: string | null;
  /** Members: the member who brought them. */
  referredBy?: string | null;
  /** Members: their birthday, month (1-12) and day, no year. Both or neither. */
  birthMonth?: number | null;
  birthDay?: number | null;
  /** The family they renew with, if any. */
  familyId?: string | null;
  /** The member keeps themselves off the attendance leaderboard. */
  hideFromLeaderboard?: boolean;
  /** The picture they or the front desk chose (see src/lib/avatars.ts); missing: the automatic face. */
  avatar?: string;
}

export interface Payment {
  id: string;
  gymId: string;
  /** Null once the member was removed: the payment stays in the gym's income. */
  memberId: string | null;
  amount: number;
  method: PaymentMethod;
  /** Months of membership; missing for a personal training pack. */
  months?: number;
  /** Sessions of a personal training pack it paid for. */
  ptSessions?: number;
  /** Demo only: see DeskOptions. */
  requestId?: string;
  paidAt: string;
  /** The payment screenshot. Open it with api.proofUrl(): this is a storage path, not a link. */
  proof?: string;
  /** The wallet's transaction number, tidied by cleanTransactionNo(). */
  transactionNo?: string;
  /** Where it was paid. */
  branchId?: string | null;
  /** Cash only: the cash close that counted it. Demo only (Supabase keeps it to itself). */
  cashCloseId?: string | null;
  /** Membership payments: the type it was sold as; null/missing: the gym's standard prices. */
  typeId?: string | null;
  /** A lapsed member came back with the comeback offer. */
  comeback?: boolean;
  /** Membership payments: what was left to pay later when it was sold (see lib/owed.ts). */
  owed?: number;
  /** A payment toward what a renewal left owed: that renewal's id. It has no months or training. */
  paysOff?: string | null;
  /** Locker rent: for how many months. It has no membership months. */
  lockerMonths?: number;
  /** A family renewal, paid by memberId for familySize people (the family may be gone since). */
  familyId?: string | null;
  familySize?: number;
  /** Membership payments: the discount used and what it took off. */
  discountId?: string | null;
  discountOff?: number;
}

export interface Exercise {
  id: string;
  gymId: string;
  name: string;
  nameMy?: string;
  muscle: MuscleGroup;
  videoUrl?: string;
  notes?: string;
}

export interface PlanItem {
  exerciseId: string;
  sets: number;
  reps: string; // e.g. "8-12" or "30s"
}

export interface PlanDay {
  title: string;
  items: PlanItem[];
}

export interface WorkoutPlan {
  id: string;
  gymId: string;
  name: string;
  level: Level;
  days: PlanDay[];
}

export interface WorkoutLog {
  id: string;
  memberId: string;
  planId: string;
  dayIndex: number;
  completed: string[]; // exercise ids
  /** Kg lifted, by exercise id (only exercises the member noted a weight for). */
  weights?: Record<string, number>;
  doneAt: string;
}

export interface BodyLog {
  id: string;
  memberId: string;
  date: string;
  weightKg: number;
  waistCm?: number;
}

/** A private body photo: only the member who took it can see it, not even the gym owner. */
export interface ProgressPhoto {
  id: string;
  memberId: string;
  takenAt: string;
  /** Image address (a short-lived link on Supabase, a data: URL in the demo). */
  photo: string;
}

export interface FoodLog {
  id: string;
  memberId: string;
  date: string; // yyyy-mm-dd
  meal: Meal;
  name: string;
  kcal?: number;
  photo?: string;
}

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface Post {
  id: string;
  gymId: string;
  authorId: string;
  kind: PostKind;
  text: string;
  photo?: string;
  createdAt: string;
  likes: string[]; // user ids
  comments: Comment[];
}

/** Someone in my gym, as everyone in the gym sees them: name, role and picture. */
export interface GymPerson {
  id: string;
  name: string;
  role: Role;
  avatar?: string;
  /** A link to their photo, when their picture is a photo. */
  photoUrl?: string;
}

/** Who an owner's announcement is for: everyone, only members or only the front desk. */
export type AnnouncementAudience = 'everyone' | 'members' | 'staff';

export interface Announcement {
  id: string;
  gymId: string;
  title: string;
  body: string;
  createdAt: string;
  /** Missing in demo data saved before audiences: everyone. */
  audience?: AnnouncementAudience;
}

/**
 * A message on a person's Notifications page: the same kinds and details as the push notifications
 * (the words come from src/lib/notifications.ts).
 */
export interface AppNotification {
  id: string;
  profileId: string;
  kind: string;
  data: Record<string, unknown>;
  /** Sent by the Gymo platform, or by the person's gym (its owner, or the app for the gym). */
  sender: 'gym' | 'gymo';
  createdAt: string;
  readAt?: string;
}

/** Who a message from the Gymo team is for: gym teams (owners and front desk), members or everyone. */
export type PlatformAudience = 'teams' | 'members' | 'everyone';

export interface PlatformMessage {
  id: string;
  audience: PlatformAudience;
  /** One gym, or every gym when missing. */
  gymId?: string;
  gymName?: string;
  title: string;
  body: string;
  recipients: number;
  createdAt: string;
}

export interface CheckIn {
  id: string;
  gymId: string;
  /** Null once the member was removed: the visit stays in the gym's totals. */
  memberId: string | null;
  at: string;
  /** Where the visit was. */
  branchId?: string | null;
  /** Demo only: the phone's id for a check-in saved offline, so sending it twice records it once. */
  requestId?: string;
  /** The phone the member checked in from (see src/lib/device.ts); none for desk check-ins. */
  deviceId?: string | null;
  /** From a phone the account had not used in 30 days while it used another: maybe someone else. */
  newPhone?: boolean;
}

/** The desk screen's changing check-in code, how many seconds it has left, and whether the printed QR is off. */
export interface LiveCheckIn {
  code: string;
  secondsLeft: number;
  liveOnly: boolean;
}

/** An account that checked in from 2 or more phones in 30 days, one not yet said to be fine. */
export interface SharedAccount {
  memberId: string;
  phones: number;
  /** The last check-in from another phone, and where. */
  lastNew: string | null;
  lastBranch: string | null;
}

/**
 * For front-desk actions saved on the phone while offline: the phone's own id for the action (sending
 * it again records it once) and when it really happened (ISO; up to 3 days back).
 */
export interface DeskOptions {
  requestId?: string;
  at?: string;
}

/** The owner's monthly report. Amounts in MMK. */
/** A membership pause: the days from starts to ends (yyyy-mm-dd) were added to the end date. */
export type ReminderChannel = 'sms' | 'viber';

/** A renewal reminder the owner or front desk sent from their phone's SMS or Viber. */
export interface Reminder {
  id: string;
  memberId: string;
  sentBy: string | null; // who sent it; null if they were removed since
  /** 'app': a notification in the app (to members not coming lately). */
  channel: ReminderChannel | 'app';
  createdAt: string;
  /**
   * 'winback': a message to a member whose membership ended; 'owed': about what they still owe; 'missing': to a
   * paid-up member who has not come lately. Missing: a renewal reminder.
   */
  kind?: 'renewal' | 'winback' | 'owed' | 'missing';
}

/** A paid-up member who has not come for the gym's missing days: their last visit (null: never) and days away. */
export interface MissingMember {
  memberId: string;
  lastVisit: string | null;
  days: number;
}

/** A month of messages to members not coming lately, and how many came within 14 days. */
export interface MissingReport {
  messaged: number;
  cameBack: number;
}

export interface MembershipPause {
  id: string;
  memberId: string;
  starts: string;
  ends: string;
  days: number;
  reason: string;
  /** Set when the owner resumed early: the unused days came off the end date again. */
  resumedOn: string | null;
  createdAt: string;
}

export type BadgeIcon = 'medal' | 'trophy' | 'flame' | 'star' | 'bolt';

/** A challenge the owner sets: come `goal` days between two dates to earn its badge. */
export interface Challenge {
  id: string;
  gymId: string;
  title: string;
  goal: number;
  starts: string;
  ends: string;
  icon: BadgeIcon;
  createdAt: string;
}

export interface ChallengeInput {
  title: string;
  goal: number;
  starts: string;
  ends: string;
  icon: BadgeIcon;
}

/** A member finished a challenge. */
export interface Badge {
  challengeId: string;
  memberId: string;
  earnedAt: string;
}

export type DiscountKind = 'percent' | 'amount';

/** A discount on memberships between two days: for everyone, or only with its code. */
export interface Discount {
  id: string;
  gymId: string;
  name: string;
  /** Null: everyone gets it while it runs. */
  code: string | null;
  kind: DiscountKind;
  /** Percent (1-90) or Ks off. */
  value: number;
  starts: string;
  ends: string;
  maxUses: number | null;
  /** The owner stopped it early. */
  stoppedAt: string | null;
  createdAt: string;
}

export interface DiscountInput {
  id?: string;
  name: string;
  code: string;
  kind: DiscountKind;
  value: number;
  starts: string;
  ends: string;
  maxUses: number | null;
}

/** How often a discount was used, and how much it took off in all. */
export interface DiscountStat {
  discountId: string;
  uses: number;
  given: number;
}

/** A member's invitation for a friend's free visit, good for a week. */
export interface GuestPass {
  id: string;
  gymId: string;
  memberId: string;
  name: string;
  phone: string;
  /** The last day the friend can come. */
  expiresOn: string;
  usedAt: string | null;
  usedBy: string | null;
  branchId: string | null;
  leadId: string | null;
  createdAt: string;
}

export type ActivityKind =
  | 'payment' | 'owedPaid' | 'saleUndone' | 'ptUndone' | 'pause' | 'resume' | 'memberEdited' | 'memberRemoved'
  | 'passwordReset' | 'expenseAdded' | 'expenseChanged' | 'expenseDeleted' | 'guestIn' | 'cashClose';

/**
 * One line of "Who did what": something the owner or front desk did to money, days or members.
 * Flagged when the front desk did something the owner should look at (a lower price, an undone sale,
 * a changed phone, a short cash count). Names are kept as they were then.
 */
export interface Activity {
  id: string;
  gymId: string;
  branchId: string | null;
  actorId: string | null;
  actorName: string;
  actorRole: Role;
  kind: ActivityKind;
  memberId: string | null;
  memberName: string;
  amount: number | null;
  /** Depends on the kind: months, method, owed, off, price, days, reason, old and new name or phone, category… */
  detail: Record<string, unknown>;
  flagged: boolean;
  at: string;
}

/** How busy the gym is: visits in the last 90 minutes, and the usual visits in each hour of today's weekday. */
export interface BusyNow {
  now: number;
  /** 24 numbers, from midnight. */
  hours: number[];
  /** The hour it is now at the gym. */
  hour: number;
  /** Whether members see it (the owner can turn it off). */
  on: boolean;
}

export type FeedbackKind = 'suggestion' | 'complaint' | 'praise';

/** A member's feedback as they or the owner see it. Sent without a name, the owner gets no member. */
export interface Feedback {
  id: string;
  kind: FeedbackKind;
  rating: number | null;
  text: string;
  anonymous: boolean;
  memberId: string | null;
  memberName: string | null;
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface FeedbackInput {
  kind: FeedbackKind;
  rating: number | null;
  text: string;
  anonymous: boolean;
}

/** Feedback as the demo keeps it: always with its member. */
export interface StoredFeedback extends Omit<Feedback, 'memberId' | 'memberName'> {
  gymId: string;
  memberId: string;
}

/** Where someone who asked about the gym heard of it, or how they asked. */
export type LeadSource = 'walkin' | 'phone' | 'facebook' | 'viber' | 'friend' | 'other';
/** New, called (contacted), became a member (joined) or not interested (lost). */
export type LeadStatus = 'new' | 'contacted' | 'joined' | 'lost';

/** Someone who asked about the gym, for the front desk to follow up. */
export interface Lead {
  id: string;
  gymId: string;
  branchId: string | null;
  name: string;
  phone: string;
  source: LeadSource;
  note: string;
  /** The day to call them next. */
  followUp: string | null;
  status: LeadStatus;
  /** The member they became. */
  memberId: string | null;
  contactedAt: string | null;
  /** When they joined or said no. */
  closedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  /** The member who brought them on a guest pass. */
  guestOf?: string | null;
}

export interface LeadInput {
  id?: string;
  name: string;
  phone: string;
  source: LeadSource;
  note: string;
  followUp: string | null;
  branchId?: string | null;
}

/** Why the gym is closed: a holiday (Thingyan), a power cut, repairs or something else. */
export type ClosureKind = 'holiday' | 'power' | 'repairs' | 'other';

/** Days the gym is closed. With extend, running memberships get those days added. */
export interface GymClosure {
  id: string;
  gymId: string;
  starts: string;
  ends: string;
  kind: ClosureKind;
  reason: string;
  extend: boolean;
  /** When the days were added to memberships (on the first closed day, or at once for past days). */
  appliedAt: string | null;
  createdAt: string;
  /** The days each member got. A member only sees their own. */
  extensions: { memberId: string; days: number }[];
}

/** For the owner's export: when each member last came, and how often lately. */
export interface MemberActivity {
  memberId: string;
  lastVisit: string | null;
  visits30d: number;
}

export interface GymReport {
  /** yyyy-mm */
  month: string;
  income: number;
  /** Income the month before, for the change. */
  incomePrev: number;
  payments: number;
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
  newMembers: number;
  visits: number;
  /** Different people who visited. */
  visitors: number;
  /** Visits per day; index 0 is the 1st. */
  byDay: number[];
  /** Visits per hour of the day, 0–23. */
  byHour: number[];
}

/** One line of the monthly attendance leaderboard. Equal visit counts share a rank. */
export interface LeaderboardRow {
  memberId: string;
  name: string;
  visits: number;
  rank: number;
}

export interface Db {
  gyms: Gym[];
  users: User[];
  payments: Payment[];
  exercises: Exercise[];
  plans: WorkoutPlan[];
  workoutLogs: WorkoutLog[];
  bodyLogs: BodyLog[];
  /** Missing in demo data saved before progress photos. */
  progressPhotos?: ProgressPhoto[];
  foodLogs: FoodLog[];
  posts: Post[];
  announcements: Announcement[];
  checkIns: CheckIn[];
  /**
   * Each branch's secret front-desk check-in code, by branch id (by gym id in demo data saved before
   * branches). Missing in demo data saved before QR check-in.
   */
  checkInCodes?: Record<string, string>;
  /** Branches whose printed QR is off: only the changing desk-screen QR works. */
  checkInLiveOnly?: Record<string, boolean>;
  /** Phones the desk said are fine for a member. */
  knownPhones?: { memberId: string; gymId: string; deviceId: string }[];
  /** Missing in demo data saved before branches: each gym then gets one (see mockApi.ts). */
  branches?: Branch[];
  /** Missing in demo data saved before the timetable. */
  classes?: GymClass[];
  classBookings?: ClassBooking[];
  /** Missing in demo data saved before membership pauses. */
  pauses?: MembershipPause[];
  reminders?: Reminder[];
  /** Missing in demo data saved before subscriptions. */
  subscriptionPayments?: SubscriptionPayment[];
  payTo?: PayTo[];
  gymPayTo?: (PayTo & { gymId: string })[];
  renewalRequests?: RenewalRequest[];
  ptPackages?: PtPackage[];
  ptPacks?: PtPack[];
  ptSessions?: PtSession[];
  expenses?: Expense[];
  cashCloses?: CashClose[];
  products?: Product[];
  sales?: Sale[];
  referralRewards?: ReferralReward[];
  membershipTypes?: MembershipType[];
  staffPay?: StaffPay[];
  dayPasses?: DayPass[];
  dayPassVisits?: DayPassVisit[];
  /** Missing in demo data saved before birthdays. */
  celebrations?: CelebrationLog[];
  /** Missing in demo data saved before lockers. */
  lockers?: Locker[];
  lockerRentals?: LockerRental[];
  families?: Family[];
  equipment?: Equipment[];
  equipmentRepairs?: EquipmentRepair[];
  closures?: GymClosure[];
  leads?: Lead[];
  feedback?: StoredFeedback[];
  challenges?: Challenge[];
  badges?: Badge[];
  guestPasses?: GuestPass[];
  discounts?: Discount[];
  activity?: Activity[];
  notifications?: AppNotification[];
  platformMessages?: PlatformMessage[];
  staffShifts?: StaffShift[];
  salaryPayments?: SalaryPayment[];
  recurringExpenses?: RecurringExpense[];
  supportPhone?: string;
  /**
   * Demo only: the other gyms in the admin console have no members or visits of their own,
   * so their owner and numbers live here, by gym id.
   */
  demoGymStats?: Record<string, DemoGymStats>;
}

export interface DemoGymStats {
  ownerName: string;
  ownerPhone: string;
  createdAt: string;
  members: number;
  activeMembers: number;
  lastCheckIn?: string;
}
