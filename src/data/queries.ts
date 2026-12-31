/** React Query hooks over `api`. Screens read data only through these. */
import { useQuery } from '@tanstack/react-query';
import { useSession } from '../store/session';
import type { LeaderboardPeriod } from '../lib/leaderboard';
import { api } from './api';

export const useMe = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['user', userId], queryFn: () => api.getUser(userId!), enabled: !!userId });
};

export const useGym = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['gym', gymId], queryFn: () => api.getGym(gymId!), enabled: !!gymId });
};

export const useDemoUsers = () => useQuery({ queryKey: ['demoUsers'], queryFn: api.demoUsers });

export const useMembers = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['members', gymId], queryFn: () => api.listMembers(gymId!), enabled: !!gymId });
};

export const useReminders = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['reminders', gymId], queryFn: () => api.listReminders(gymId!), enabled: !!gymId });
};

export const useBranches = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['branches', gymId], queryFn: () => api.listBranches(gymId!), enabled: !!gymId });
};

export const useStaff = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['staff', gymId], queryFn: () => api.listStaff(gymId!), enabled: !!gymId });
};

export const useMember = (memberId?: string) =>
  useQuery({ queryKey: ['user', memberId], queryFn: () => api.getUser(memberId!), enabled: !!memberId });

export const usePayments = (memberId?: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({
    queryKey: ['payments', gymId, memberId ?? 'all'],
    queryFn: () => api.listPayments(gymId!, memberId),
    enabled: !!gymId,
  });
};

export const useCheckIns = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['checkIns', gymId], queryFn: () => api.listCheckIns(gymId!), enabled: !!gymId });
};

export const useMemberActivity = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['memberActivity', gymId], queryFn: () => api.memberActivity(gymId!), enabled: !!gymId });
};

export const useClasses = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['classes', gymId], queryFn: () => api.listClasses(gymId!), enabled: !!gymId });
};

/** Where the gym's members pay: its wallet accounts. */
export const useGymPayTo = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['gymPayTo', gymId], queryFn: () => api.listGymPayTo(gymId!), enabled: !!gymId });
};

/** Renewals sent from the app: a member's own, or (`all`, for the front desk) the whole gym's. Newest first. */
export const useRenewalRequests = (all = false) => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  const memberId = all ? undefined : userId ?? undefined;
  return useQuery({
    queryKey: ['renewals', gymId, memberId ?? 'all'], queryFn: () => api.listRenewalRequests(gymId!, memberId), enabled: !!gymId,
  });
};

/** How full each bookable class of the next 7 days is, with the signed-in member's own booking. */
export const useClassSpots = () => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['classSpots', gymId, userId], queryFn: () => api.listClassSpots(gymId!, userId ?? undefined), enabled: !!gymId });
};

/** Who booked one session of a class (owner and front desk). */
export const useClassBookings = (classId?: string, date?: string) =>
  useQuery({ queryKey: ['classBookings', classId, date], queryFn: () => api.listClassBookings(classId!, date!), enabled: !!classId && !!date });

/** The owner's expenses for a month (yyyy-mm), the monthly costs, and the profit report. */
export const useExpenses = (month: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['expenses', gymId, month], queryFn: () => api.listExpenses(gymId!, month), enabled: !!gymId });
};
export const useRecurringExpenses = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['recurringExpenses', gymId], queryFn: () => api.listRecurringExpenses(gymId!), enabled: !!gymId });
};
export const useProfitReport = (month: string, branchId: string | null) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['profitReport', gymId, month, branchId], queryFn: () => api.profitReport(gymId!, month, branchId), enabled: !!gymId });
};

/** The cash drawer at a branch since its last close (the money in it for the owner only). */
export const useCashDrawer = (branchId: string | null) => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: ['cashDrawer', gymId, userId, branchId], queryFn: () => api.cashDrawer(gymId!, userId!, branchId), enabled: !!gymId && !!userId,
  });
};
/** A month's cash closes: all of them for the owner, the front desk's own for them. */
export const useCashCloses = (month: string) => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: ['cashCloses', gymId, userId, month], queryFn: () => api.listCashCloses(gymId!, userId!, month), enabled: !!gymId && !!userId,
  });
};

/** What the front desk sells. */
export const useProducts = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['products', gymId], queryFn: () => api.listProducts(gymId!), enabled: !!gymId });
};
/** One day's shop sales (yyyy-mm-dd). */
export const useSales = (day: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['sales', gymId, day], queryFn: () => api.listSales(gymId!, day), enabled: !!gymId });
};
export const useShopReport = (month: string, branchId: string | null) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['shopReport', gymId, month, branchId], queryFn: () => api.shopReport(gymId!, month, branchId), enabled: !!gymId });
};

/** Paid-up members not coming lately, longest away first. */
export const useMissing = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['missing', gymId], queryFn: () => api.listMissing(gymId!), enabled: !!gymId });
};

/** Accounts that checked in from more than one phone in 30 days. */
export const useSharedAccounts = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['sharedAccounts', gymId], queryFn: () => api.listSharedAccounts(gymId!), enabled: !!gymId });
};

/** The owner's numbers for messages to members not coming lately (yyyy-mm). */
export const useMissingReport = (month: string, enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['missingReport', gymId, month], queryFn: () => api.missingReport(gymId!, month), enabled: !!gymId && enabled });
};

/** The owner's win-back numbers for a month (yyyy-mm). */
export const useWinbackReport = (month: string, enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['winbackReport', gymId, month], queryFn: () => api.winbackReport(gymId!, month), enabled: !!gymId && enabled });
};

/** Day passes that can still be used, and those that ended in the last 30 days. */
export const useDayPasses = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['dayPasses', gymId], queryFn: () => api.listDayPasses(gymId!), enabled: !!gymId });
};

/** Birthdays and milestones around today, for the owner and front desk. */
export const useCelebrations = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['celebrations', gymId], queryFn: () => api.listCelebrations(gymId!), enabled: !!gymId });
};

/** The gym's lockers (members see them too: numbers only). */
export const useLockers = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['lockers', gymId], queryFn: () => api.listLockers(gymId!), enabled: !!gymId });
};

/** Locker rentals still running or to come: the gym's for the desk; a member sees only their own. */
export const useLockerRentals = (memberId?: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['lockerRentals', gymId, memberId], queryFn: () => api.listLockerRentals(gymId!, memberId), enabled: !!gymId });
};

/** The gym's families (members renewed together), for the owner and front desk. */
export const useFamilies = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['families', gymId], queryFn: () => api.listFamilies(gymId!), enabled: !!gymId });
};

/** The member's own family, as they see it on Me. */
export const useMyFamily = (memberId?: string) =>
  useQuery({ queryKey: ['myFamily', memberId], queryFn: () => api.myFamily(memberId!), enabled: !!memberId });

/** The gym's machines and which are out of order (members see them too). */
export const useEquipment = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['equipment', gymId], queryFn: () => api.listEquipment(gymId!), enabled: !!gymId });
};

/** Repairs and services with their cost: only for the owner. */
export const useRepairs = (enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['repairs', gymId], queryFn: () => api.listRepairs(gymId!), enabled: !!gymId && enabled });
};

/** The owner's month (yyyy-mm) of day passes. */
export const useDayPassReport = (month: string, branch: string | null) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['dayPassReport', gymId, month, branch], queryFn: () => api.dayPassReport(gymId!, month, branch), enabled: !!gymId });
};

/** A staff member's shifts that started in a month (yyyy-mm), and the open one, newest first. */
export const useStaffShifts = (staffId: string | null | undefined, month: string) =>
  useQuery({ queryKey: ['staffShifts', staffId, month], queryFn: () => api.listStaffShifts(staffId!, month), enabled: !!staffId });

/** A staff member's salary and shift start. */
export const useStaffPay = (staffId: string | null | undefined) =>
  useQuery({ queryKey: ['staffPay', staffId], queryFn: () => api.getStaffPay(staffId!), enabled: !!staffId });

/** The owner's month of staff attendance and salary. */
export const useStaffMonth = (month: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['staffMonth', gymId, month], queryFn: () => api.staffMonth(gymId!, month), enabled: !!gymId });
};

/** The gym's membership types (Student, Couple…), taken-off ones last. */
export const useMembershipTypes = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['membershipTypes', gymId], queryFn: () => api.listMembershipTypes(gymId!), enabled: !!gymId });
};

/** The owner's membership income by type for a month (yyyy-mm). */
export const useTypeReport = (month: string, branchId: string | null) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['typeReport', gymId, month, branchId], queryFn: () => api.membershipTypeReport(gymId!, month, branchId), enabled: !!gymId });
};

/** A member's invite code, the friends they brought and the free days earned. */
export const useMyReferrals = (enabled = true) => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['myReferrals', userId], queryFn: () => api.myReferrals(userId!), enabled: !!userId && enabled });
};

/** The owner's referral numbers for a month (yyyy-mm). */
export const useReferralReport = (month: string, enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['referralReport', gymId, month], queryFn: () => api.referralReport(gymId!, month), enabled: !!gymId && enabled });
};

/** The personal training packs the gym sells. */
export const usePtPackages = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['ptPackages', gymId], queryFn: () => api.listPtPackages(gymId!), enabled: !!gymId });
};

/** One member's training packs and sessions. */
export const usePtPacks = (memberId?: string | null) =>
  useQuery({ queryKey: ['ptPacks', memberId], queryFn: () => api.listPtPacks(memberId!), enabled: !!memberId });
export const usePtSessions = (memberId?: string | null) =>
  useQuery({ queryKey: ['ptSessions', memberId], queryFn: () => api.listPtSessions(memberId!), enabled: !!memberId });

/** The owner's personal training numbers for a month (yyyy-mm). */
export const usePtReport = (month: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['ptReport', gymId, month], queryFn: () => api.ptReport(gymId!, month), enabled: !!gymId });
};

/** One member's booked classes of the last 30 days, with who came. */
export const useMemberBookings = (memberId?: string) =>
  useQuery({ queryKey: ['memberBookings', memberId], queryFn: () => api.listMemberBookings(memberId!), enabled: !!memberId });

/** The owner's class numbers for a month (yyyy-mm). */
export const useClassReport = (month: string) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['classReport', gymId, month], queryFn: () => api.classReport(gymId!, month), enabled: !!gymId });
};

export const usePauses = (memberId?: string) =>
  useQuery({ queryKey: ['pauses', memberId], queryFn: () => api.listPauses(memberId!), enabled: !!memberId });

/** The gym's challenges, newest first. */
export const useChallenges = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['challenges', gymId], queryFn: () => api.listChallenges(gymId!), enabled: !!gymId });
};

/** Badges earned in the gym (members don't see those of members off the leaderboard). */
export const useBadges = () => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['badges', gymId], queryFn: () => api.listBadges(gymId!, userId!), enabled: !!gymId && !!userId });
};

/** The gym's discounts (members see only those without a code). */
/** A month's "Who did what" (yyyy-mm), newest first. Owner only. */
export const useActivity = (month: string, enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['activity', gymId, month], queryFn: () => api.listActivity(gymId!, month), enabled: enabled && !!gymId });
};

export const useDiscounts = () => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['discounts', gymId], queryFn: () => api.listDiscounts(gymId!, userId!), enabled: !!gymId && !!userId });
};

/** How often each discount was used and what it took off. Owner only. */
export const useDiscountStats = (enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['discountStats', gymId], queryFn: () => api.discountStats(gymId!), enabled: !!gymId && enabled });
};

/** Guest passes: the member's own, or the gym's for the owner and desk. */
export const useGuestPasses = () => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['guestPasses', gymId, userId], queryFn: () => api.listGuestPasses(gymId!, userId!), enabled: !!gymId && !!userId });
};

/** How busy the gym is now (at the branch in view, else the person's own): fresh every 5 minutes. */
export const useBusy = (branchId?: string | null) => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: ['busy', gymId, branchId ?? null], queryFn: () => api.gymBusy(gymId!, userId!, branchId),
    enabled: !!gymId && !!userId, refetchInterval: 5 * 60_000,
  });
};

/** The member's own feedback, newest first. */
export const useMyFeedback = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['feedback', 'mine', userId], queryFn: () => api.myFeedback(userId!), enabled: !!userId });
};

/** The gym's feedback: only for the owner. */
export const useGymFeedback = (enabled = true) => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['feedback', 'gym', gymId], queryFn: () => api.gymFeedback(gymId!, userId!), enabled: !!gymId && !!userId && enabled });
};

/** People who asked about the gym, newest first: the owner's and front desk's only. */
export const useLeads = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['leads', gymId], queryFn: () => api.listLeads(gymId!), enabled: !!gymId });
};

/** The gym's closed days, newest first. */
export const useClosures = () => {
  const gymId = useSession((s) => s.gymId);
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['closures', gymId], queryFn: () => api.listClosures(gymId!, userId), enabled: !!gymId });
};

/** Members by days at the gym this week, month (default) or year. */
export const useLeaderboard = (period: LeaderboardPeriod = 'month') => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['leaderboard', gymId, period], queryFn: () => api.leaderboard(gymId!, period), enabled: !!gymId });
};

export const usePlans = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['plans', gymId], queryFn: () => api.listPlans(gymId!), enabled: !!gymId });
};

export const useExercises = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['exercises', gymId], queryFn: () => api.listExercises(gymId!), enabled: !!gymId });
};

export const usePlan = (planId?: string) =>
  useQuery({ queryKey: ['plan', planId], queryFn: () => api.getPlan(planId!), enabled: !!planId });

export const useAnnouncements = () => {
  const gymId = useSession((s) => s.gymId);
  const role = useSession((s) => s.role);
  return useQuery({
    queryKey: ['announcements', gymId, role],
    queryFn: () => api.listAnnouncements(gymId!, role),
    enabled: !!gymId,
  });
};

/** The signed-in person's notifications. Live updates refresh them; a minute's check covers a lost connection. */
export const useNotifications = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => api.listNotifications(userId!),
    enabled: !!userId,
    refetchInterval: 60_000,
  });
};

export const useMyCheckIns = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['myCheckIns', userId], queryFn: () => api.listMemberCheckIns(userId!), enabled: !!userId });
};

export const useWorkoutLogs = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['workoutLogs', userId], queryFn: () => api.listWorkoutLogs(userId!), enabled: !!userId });
};

/** A member's workouts, for the owner's member page. */
export const useMemberWorkoutLogs = (memberId?: string) =>
  useQuery({ queryKey: ['workoutLogs', memberId], queryFn: () => api.listWorkoutLogs(memberId!), enabled: !!memberId });

export const useBodyLogs = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['bodyLogs', userId], queryFn: () => api.listBodyLogs(userId!), enabled: !!userId });
};

export const useFoodLogs = (date: string) => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['foodLogs', userId, date], queryFn: () => api.listFoodLogs(userId!, date), enabled: !!userId });
};

export const useGymUsers = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['gymUsers', gymId], queryFn: () => api.listGymUsers(gymId!), enabled: !!gymId });
};

export const usePosts = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['posts', gymId], queryFn: () => api.listPosts(gymId!), enabled: !!gymId });
};

export const useProgressPhotos = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['progressPhotos', userId], queryFn: () => api.listProgressPhotos(userId!), enabled: !!userId });
};

export const useSubscriptionPlans = () =>
  useQuery({ queryKey: ['subscriptionPlans'], queryFn: api.listSubscriptionPlans, staleTime: 60 * 60 * 1000 });

export const usePayTo = () => useQuery({ queryKey: ['payTo'], queryFn: api.listPayTo });

export const useSubscriptionPayments = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({
    queryKey: ['subscriptionPayments', gymId],
    queryFn: () => api.listSubscriptionPayments(gymId!),
    enabled: !!gymId,
  });
};

/** Whether this login is on the Gymo team. */

/** Gymo's support phone, also before logging in; null until Gymo sets one. */
export const useSupportPhone = () => useQuery({ queryKey: ['supportPhone'], queryFn: api.supportPhone, staleTime: 60 * 60 * 1000 });
