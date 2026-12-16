/**
 * The Supabase client, or null when no project is configured (the app then runs the offline demo).
 * Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).
 */
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** In the Android/iOS apps the login is kept in native storage, which the OS does not clear like web storage. */
const nativeStorage: SupportedStorage = {
  getItem: async (k) => (await Preferences.get({ key: k })).value,
  setItem: (k, v) => Preferences.set({ key: k, value: v }),
  removeItem: (k) => Preferences.remove({ key: k }),
};

export const supabase = url && key
  ? createClient<Database>(url, key, {
    auth: {
      storage: Capacitor.isNativePlatform() ? nativeStorage : undefined,
      storageKey: 'gymo-auth',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  : null;
