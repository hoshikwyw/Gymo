/**
 * Every user action in Gymo goes through `runAction`, so each one shows a Ding toast:
 * "loading" while it runs, then "success" or a translated error.
 * https://ding.yusufcengiz.dev/
 */
import { toast } from '@yusufceng1z/ding-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import i18n from '../i18n';
import { AppError } from '../data/errors';
import { reportError } from './monitoring';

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

/** How long result toasts stay. Ding keeps error toasts until dismissed by default, which on a
 *  phone covers the buttons beneath them, so errors also close on their own (just more slowly). */
const SUCCESS_MS = 3000;
const ERROR_MS = 6000;

/** Runs a promise-returning action with a loading → success/error toast. Errors are shown, then rethrown. */
export async function runAction<T>(fn: () => Promise<T>, msgs: ActionMessages<T>): Promise<T> {
  const id = toast.loading(i18n.t(msgs.loading ?? 'toast.working'));
  try {
    const result = await fn();
    const title = typeof msgs.success === 'function' ? msgs.success(result) : i18n.t(msgs.success);
    toast.update(id, { type: 'success', title, duration: SUCCESS_MS });
    return result;
  } catch (e) {
    toast.update(id, { type: 'error', title: errorMessage(e), duration: ERROR_MS });
    // Lost connections and app errors are expected; anything else is a bug worth hearing about.
    if (!(e instanceof AppError) && navigator.onLine) reportError(e);
    throw e;
  }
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
        // App errors ("already checked in" etc.) are expected and already shown in a toast.
        if (!(e instanceof AppError)) console.error(e);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [qc],
  );

  return { run, busy };
}
