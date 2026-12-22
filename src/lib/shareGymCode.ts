import { useTranslation } from 'react-i18next';
import { useGym } from '../data/queries';
import { useAction } from './notify';

/** Shares "Join <gym> on Gymo! Use gym code: …" with the phone's share sheet, or copies it. */
export function useShareGymCode() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { run } = useAction();

  return async () => {
    if (!gym) return;
    const text = t('more.shareText', { gym: gym.name, code: gym.joinCode });
    if (!navigator.share) {
      await run(() => navigator.clipboard.writeText(text), { success: 'toast.codeCopied' });
      return;
    }
    try {
      await navigator.share({ title: 'Gymo', text });
    } catch {
      // The user closed the share sheet: nothing to report.
    }
  };
}
