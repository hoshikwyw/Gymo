import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gymo.app',
  appName: 'Gymo',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      // Hidden by the app once the first screen has rendered (see src/native.ts).
      launchAutoHide: false,
      backgroundColor: '#FF5A1F',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F6F6F8',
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
