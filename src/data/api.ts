/**
 * Gymo data API used by every screen. With a Supabase project configured (.env.local) it talks
 * to Supabase; without one it runs the offline demo stored in the browser.
 */
import { mockApi } from './mockApi';
import { supabase } from './supabase';
import { createSupabaseApi } from './supabaseApi';

export { AppError } from './errors';
export type { CreateGymInput, GymoApi, JoinInput, LiveTable } from './mockApi';

export const backend: 'supabase' | 'demo' = supabase ? 'supabase' : 'demo';

export const api = supabase ? createSupabaseApi(supabase) : mockApi;
