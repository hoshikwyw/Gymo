// Domain model for Gymo. These shapes map 1:1 to future Supabase tables.

export type Role = 'owner' | 'member';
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
  /** Set after the front desk reset the password: the person must choose a new one before going on. */
  mustChangePassword?: boolean;
  // Member-only fields
  membershipEnd?: string | null; // ISO date; null = never paid
  planId?: string | null;
  planDay?: number; // index of the next day to do in the assigned plan
  goal?: string;
  goalWeightKg?: number;
  heightCm?: number;
}

export interface Payment {
  id: string;
  gymId: string;
  /** Null once the member was removed: the payment stays in the gym's income. */
  memberId: string | null;
  amount: number;
  method: PaymentMethod;
  months: number;
  paidAt: string;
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

export interface Announcement {
  id: string;
  gymId: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface CheckIn {
  id: string;
  gymId: string;
  /** Null once the member was removed: the visit stays in the gym's totals. */
  memberId: string | null;
  at: string;
}

/** The owner's monthly report. Amounts in MMK. */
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
  /** Each gym's secret front-desk check-in code, by gym id. Missing in demo data saved before QR check-in. */
  checkInCodes?: Record<string, string>;
}
