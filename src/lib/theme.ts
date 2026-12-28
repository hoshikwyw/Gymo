/**
 * Light or dark appearance. "auto" follows the phone. The choice is saved with the session, so it
 * survives a restart, and it is applied before the first render so the wrong colors never flash.
 */
import { StatusBar, Style } from '@capacitor/status-bar';
import { useSyncExternalStore } from 'react';
import { isNative } from '../native';
import { useSession } from '../store/session';

export type ThemePreference = 'auto' | 'light' | 'dark';
/** Text size for the whole app: the type scale and Ionic's own text grow together (theme/variables.css). */
export type TextSize = 'normal' | 'large' | 'larger';
export const TEXT_SIZES: TextSize[] = ['normal', 'large', 'larger'];

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

const isDark = () => {
  const { theme } = useSession.getState();
  return theme === 'dark' || (theme !== 'light' && systemDark.matches);
};

const subscribe = (onChange: () => void) => {
  const unsubscribe = useSession.subscribe(onChange);
  systemDark.addEventListener('change', onChange);
  return () => {
    unsubscribe();
    systemDark.removeEventListener('change', onChange);
  };
};

/** True while the dark colors are showing. */
export const useIsDark = () => useSyncExternalStore(subscribe, isDark);

function apply() {
  const dark = isDark();
  const background = dark ? '#1f262d' : '#f7f8f9';
  document.documentElement.classList.toggle('dark', dark);
  const { textSize } = useSession.getState();
  document.documentElement.classList.toggle('text-large', textSize === 'large');
  document.documentElement.classList.toggle('text-larger', textSize === 'larger');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
  if (isNative) {
    // Style.Dark means light text for a dark background, and the other way round.
    void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color: background }).catch(() => undefined);
  }
}

export function setupTheme() {
  apply();
  subscribe(apply);
}
