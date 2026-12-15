/**
 * Platform setup that differs between the browser (PWA) and the Android / iOS apps.
 */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const isNative = Capacitor.isNativePlatform();

/** Runs once at startup, before the first render. */
export async function setupPlatform() {
  if (!isNative) {
    // Offline support for the web app: cache the app shell so it opens with no connection.
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({ immediate: true });
    return;
  }
  // Dark status bar text on the light app background.
  await StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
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
