/**
 * Every user action in Gymo goes through `runAction`, so each one shows a Ding toast:
 * "loading" while it runs, then "success" or a translated error.
 * https://ding.yusufcengiz.dev/
 */
import { toast } from '@yusufceng1z/ding-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import i18n from '../i18n';
import { AppError } from '../data/api';

export { toast };

/** Turns any thrown error into a message in the current language. */
export const errorMessage = (e: unknown) =>
  e instanceof AppError && i18n.exists(e.message) ? i18n.t(e.message) : i18n.t('toast.error');

export interface ActionMessages<T> {
  /** i18n key or text shown while the action runs. Defaults to "Working…". */
  loading?: string;
  /** i18n key, or a function of the result returning text. */
  success: string | ((result: T) => string);
}

/** Runs a promise-returning action with a loading → success/error toast. Errors are shown, then rethrown. */
export function runAction<T>(fn: () => Promise<T>, msgs: ActionMessages<T>): Promise<T> {
  return toast.promise(fn, {
    loading: i18n.t(msgs.loading ?? 'toast.working'),
    success: (r: T) => (typeof msgs.success === 'function' ? msgs.success(r) : i18n.t(msgs.success)),
    error: errorMessage,
  });
}

/**
 * Hook form of `runAction` for screens: shows toasts, refreshes all cached data
 * when the action succeeds, and tracks `busy` for disabling buttons.
 * `run` resolves to the result, or `undefined` when the action failed (the error toast was already shown).
 */
export function useAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, msgs: ActionMessages<T>): Promise<T | undefined> => {
      setBusy(true);
      try {
        const result = await runAction(fn, msgs);
        // Refresh in the background: callers often navigate right away (e.g. after a delete),
        // and must not wait for a refetch of data that no longer exists.
        void qc.invalidateQueries();
        return result;
      } catch (e) {
        console.error(e);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [qc],
  );

  return { run, busy };
}
