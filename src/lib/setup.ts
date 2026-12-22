/**
 * "Get your gym ready": the first-day checklist a new owner sees on Home. Each step is done when
 * the gym's own data shows it (no ticking boxes by hand), so it stays right on every phone.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useCheckIns, useGym, useMembers, usePayments, usePlans } from '../data/queries';
import { calendar, coin, dumbbell, home, personAdd, qr, share } from './icons';

export type SetupStepId = 'details' | 'hours' | 'members' | 'payment' | 'plan' | 'invite' | 'checkIn';

export interface SetupStep {
  id: SetupStepId;
  done: boolean;
  icon: string;
  /** Where the step's button goes; 'gym' opens the gym's details, 'share' shares the join code. */
  to: string | 'gym' | 'share';
}

/** The steps in the order a new gym usually does them. Undefined while the data is still loading. */
export function useSetupSteps(): SetupStep[] | undefined {
  const gym = useGym();
  const members = useMembers();
  const payments = usePayments();
  const plans = usePlans();
  const checkIns = useCheckIns();
  if (!gym.data || !members.data || !payments.data || !plans.data || !checkIns.data) return undefined;
  const g = gym.data;
  return [
    { id: 'details', done: g.address.trim() !== '', icon: home, to: 'gym' },
    { id: 'hours', done: Boolean(g.hours), icon: calendar, to: '/owner/more/timetable' },
    { id: 'members', done: members.data.length > 0, icon: personAdd, to: '/owner/members' },
    { id: 'payment', done: payments.data.length > 0, icon: coin, to: '/owner/members' },
    { id: 'plan', done: plans.data.length > 0, icon: dumbbell, to: '/owner/workouts' },
    { id: 'invite', done: members.data.some((m) => m.appLinked), icon: share, to: 'share' },
    { id: 'checkIn', done: checkIns.data.length > 0, icon: qr, to: '/owner/more/checkin-qr' },
  ];
}

interface SetupState {
  /** Gyms whose owner closed the checklist. */
  hidden: Record<string, boolean>;
  /** Gyms whose owner saw the checklist unfinished: only they get the "all set" message at the end.
   *  (A gym that was already running when Gymo got the checklist never sees it.) */
  started: Record<string, boolean>;
  setHidden: (gymId: string, hidden: boolean) => void;
  markStarted: (gymId: string) => void;
}

export const useSetupStore = create<SetupState>()(
  persist(
    (set) => ({
      hidden: {},
      started: {},
      setHidden: (gymId, hidden) => set((s) => ({ hidden: { ...s.hidden, [gymId]: hidden } })),
      markStarted: (gymId) => set((s) => (s.started[gymId] ? s : { started: { ...s.started, [gymId]: true } })),
    }),
    { name: 'gymo-setup', version: 1 },
  ),
);
