/**
 * Platform setup that differs between the browser (PWA) and the Android / iOS apps.
 */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';

export const isNative = Capacitor.isNativePlatform();

/**
 * Google Play and the App Store only allow paying for Gymo inside the app through their own billing.
 * So the phone apps show the Gymo plan's status, with no prices, pay buttons or payment accounts,
 * and neutral wording; owners pay in the web app. VITE_STORE_RULES=true does the same in a web build,
 * so the browser tests can check it.
 */
export const storeRules = isNative || import.meta.env.VITE_STORE_RULES === 'true';

/** Runs once at startup, before the first render. The status bar follows the theme: see lib/theme.ts. */
export async function setupPlatform() {
  if (!isNative) {
    // Offline support for the web app: cache the app shell so it opens with no connection.
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({ immediate: true });
  }
}

/** Hides the native splash screen once React has drawn the first screen (launchAutoHide is off). */
export function hideSplash() {
  if (isNative) void SplashScreen.hide({ fadeOutDuration: 200 });
}

/**
 * Android hardware back button: Ionic already closes modals and goes back a page.
 * This lowest-priority handler only runs on a screen with nowhere to go back to (a tab root),
 * and closes the app there, as Android users expect.
 */
export function handleAndroidBack(canGoBack: () => boolean) {
  const onBack = (ev: Event) => {
    (ev as CustomEvent<{ register: (priority: number, handler: () => void) => void }>).detail.register(-1, () => {
      if (!canGoBack()) void App.exitApp();
    });
  };
  document.addEventListener('ionBackButton', onBack);
  return () => document.removeEventListener('ionBackButton', onBack);
}
