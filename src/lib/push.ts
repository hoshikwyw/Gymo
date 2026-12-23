/**
 * Push notifications on the phone apps: asking for permission, registering this phone with Gymo,
 * and forgetting it on log out. The server side queues and sends them (see
 * supabase/migrations/20270107000000_push_notifications.sql and supabase/functions/push).
 *
 * Android only for now, and only in a build with Firebase set up (android/app/google-services.json,
 * see docs/PRODUCTION.md). Without Firebase, asking for a token would crash the app, so the switch
 * and the prompt don't appear.
 */
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { api } from '../data/api';
import { useSession } from '../store/session';

export const pushSupported = Capacitor.getPlatform() === 'android' && import.meta.env.VITE_PUSH_ANDROID === 'true';

/** The token this phone registered with, so log out can remove it. */
const TOKEN_KEY = 'gymo-push-token';

/** Android shows notifications in a channel; people can tune it in the phone's settings. */
async function ensureChannel() {
  await PushNotifications.createChannel({
    id: 'gymo', name: 'Gymo', description: 'Renewals, announcements and comments', importance: 4, visibility: 1, lights: true, vibration: true,
  });
}

/** Asks Firebase for this phone's token. */
function fetchToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const handles = [
      PushNotifications.addListener('registration', ({ value }) => {
        void Promise.all(handles).then((hs) => hs.forEach((h) => void h.remove()));
        resolve(value);
      }),
      PushNotifications.addListener('registrationError', (e) => {
        void Promise.all(handles).then((hs) => hs.forEach((h) => void h.remove()));
        reject(new Error(e.error));
      }),
    ];
    void PushNotifications.register().catch(reject);
  });
}

export type PushResult = 'on' | 'denied' | 'failed';

/**
 * Turns notifications on for the signed-in person on this phone. Asks for permission when it
 * hasn't been given yet (`ask`); with `ask` false it only refreshes an existing registration
 * (a new token, another language, another person on the same phone).
 */
export async function turnOnPush({ ask = true } = {}): Promise<PushResult> {
  if (!pushSupported) return 'failed';
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted' && ask) perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return 'denied';
    await ensureChannel();
    const token = await fetchToken();
    await api.registerPushDevice(token, 'android', useSession.getState().lang);
    localStorage.setItem(TOKEN_KEY, token);
    return 'on';
  } catch {
    return 'failed';
  }
}

/** Stops notifications to this phone: from Settings, and before logging out. */
export async function forgetPushDevice() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  localStorage.removeItem(TOKEN_KEY);
  await api.unregisterPushDevice(token).catch(() => {});
}
