import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n, { type Lang } from '../i18n';
import type { Role } from '../data/types';

interface SessionState {
  userId: string | null;
  gymId: string | null;
  role: Role | null;
  lang: Lang;
  login: (user: { id: string; gymId: string; role: Role }) => void;
  logout: () => void;
  setLang: (lang: Lang) => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      userId: null,
      gymId: null,
      role: null,
      lang: (i18n.language as Lang) ?? 'en',
      login: (user) => set({ userId: user.id, gymId: user.gymId, role: user.role }),
      logout: () => set({ userId: null, gymId: null, role: null }),
      setLang: (lang) => {
        void i18n.changeLanguage(lang);
        set({ lang });
      },
    }),
    { name: 'gymo-session' },
  ),
);
