import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { forgetPushDevice } from './push';
import { useSession } from '../store/session';
import { toast } from './notify';

/** Logs out here and on the server, and goes back to the welcome screen. */
export function useLogout() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const logout = useSession((s) => s.logout);
  return () => {
    // Set the URL first: logging out remounts the router, which reads it (see App.tsx).
    window.history.replaceState(null, '', '/welcome');
    logout();
    qc.clear();
    // Stop this phone's notifications while still signed in on the server, then sign out there.
    void forgetPushDevice().finally(() => api.logout());
    toast.info(t('toast.loggedOut'));
  };
}
