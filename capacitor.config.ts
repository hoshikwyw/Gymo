import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gymo.app',
  appName: 'Gymo',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      // Hidden by the app once the first screen has rendered (see src/native.ts).
      launchAutoHide: false,
      backgroundColor: '#1F262D',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      // The app opens dark; src/lib/theme.ts changes this when the light look is chosen.
      style: 'DARK',
      backgroundColor: '#1F262D',
      overlaysWebView: false,
    },
    Keyboard: {
      // Resize the web view so inputs in modals stay visible above the keyboard.
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
