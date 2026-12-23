import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n, { type Lang } from '../i18n';
import type { Role } from '../data/types';
import type { ThemePreference } from '../lib/theme';

interface SessionState {
  userId: string | null;
  gymId: string | null;
  role: Role | null;
  lang: Lang;
  theme: ThemePreference;
  /** Play a soft tone with each toast. */
  sound: boolean;
  /** Push notifications on this phone: null until the person has been asked (phone apps only). */
  push: boolean | null;
  /** The branch the owner or front desk is looking at: a branch id, 'all', or null for the default (see lib/branches.ts). */
  branchView: string | null;
  login: (user: { id: string; gymId: string; role: Role }) => void;
  logout: () => void;
  setLang: (lang: Lang) => void;
  setTheme: (theme: ThemePreference) => void;
  setSound: (sound: boolean) => void;
  setPush: (push: boolean) => void;
  setBranchView: (branch: string | null) => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      userId: null,
      gymId: null,
      role: null,
      lang: (i18n.language as Lang) ?? 'en',
      theme: 'dark',
      sound: true,
      push: null,
      branchView: null,
      login: (user) => set({ userId: user.id, gymId: user.gymId, role: user.role }),
      logout: () => set({ userId: null, gymId: null, role: null, branchView: null }),
      setLang: (lang) => {
        void i18n.changeLanguage(lang);
        set({ lang });
      },
      setTheme: (theme) => set({ theme }),
      setSound: (sound) => set({ sound }),
      setPush: (push) => set({ push }),
      setBranchView: (branchView) => set({ branchView }),
    }),
    {
      name: 'gymo-session',
      version: 1,
      // Version 1 made dark the main look: everyone starts there once, and can still change it.
      migrate: (saved) => ({ ...(saved as SessionState), theme: 'dark' as const }),
    },
  ),
);

/** Where each role starts: owner and front-desk staff share the gym screens. */
export const homePath = (role: Role) => (role === 'member' ? '/member/today' : '/owner/dashboard');

/** True for the gym owner; false for front-desk staff, who don't see money, settings or staff management. */
export const useIsOwner = () => useSession((s) => s.role === 'owner');
