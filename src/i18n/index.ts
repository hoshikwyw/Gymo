import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en';
import my from './my';

export type Lang = 'en' | 'my';

const saved = (() => {
  try {
    const raw = localStorage.getItem('gymo-session');
    return (raw && (JSON.parse(raw).state?.lang as Lang)) || 'en';
  } catch {
    return 'en';
  }
})();

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, my: { translation: my } },
  lng: saved,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

const applyLang = (lng: string) => {
  document.documentElement.lang = lng;
  document.documentElement.classList.toggle('lang-my', lng === 'my');
};
applyLang(saved);
i18n.on('languageChanged', applyLang);

export default i18n;
