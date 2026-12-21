/**
 * A soft tone on every toast: success rises, error falls, warning double-taps, info is one note.
 * Loading stays silent, because it always turns into a success or an error a moment later.
 * People can switch it off next to Appearance; the choice is saved with the session.
 * https://ding.yusufcengiz.dev/docs.html
 */
import { chime } from '@yusufceng1z/ding';
import { toast } from '@yusufceng1z/ding-react';
import { useSession } from '../store/session';

/** 0–1. A little above Ding's 0.5, because gyms are noisy. */
const VOLUME = 0.7;

/**
 * Phones only allow sound that was started by a tap, but most toasts arrive after the server answers.
 * A muted tone on the first tap unlocks audio for them. Phones may lock it again in the background,
 * so the next tap after coming back unlocks it once more.
 */
function unlockOnTap() {
  const arm = () => window.addEventListener('click', () => chime('info', 0), { once: true, capture: true });
  arm();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) arm();
  });
}

/** Ding shows an identical toast as a counter ("2") without a tone, so play it here. */
function soundOnRepeat() {
  let counts = new Map<string, number>();
  toast.subscribe(() => {
    const { toasts } = toast.getState();
    for (const { id, type, count } of toasts) {
      if (useSession.getState().sound && count > (counts.get(id) ?? count)) chime(type, VOLUME);
    }
    counts = new Map(toasts.map(({ id, count }) => [id, count]));
  });
}

export function setupSound() {
  const apply = () => toast.configure({ sound: useSession.getState().sound, volume: VOLUME });
  apply();
  useSession.subscribe(apply);
  unlockOnTap();
  soundOnRepeat();
}
