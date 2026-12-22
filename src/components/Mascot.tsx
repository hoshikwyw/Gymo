import { IonButton } from '@ionic/react';
import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { reportError } from '../lib/monitoring';

/** Width / height of each picture in public/brand/bear, so its space is reserved before it loads (no layout jump). */
const POSES = {
  /** Waving: log in. */
  wave: 402 / 480,
  /** Waving with a member card: sign up. */
  welcome: 405 / 480,
  /** Holding up a phone with a QR code: check in. */
  checkin: 366 / 480,
  /** Barbell overhead: a finished workout. */
  lift: 495 / 480,
  /** Thumbs up with a whistle: something the coach or owner still has to add. */
  coach: 385 / 480,
  /** Thumbs up: "your turn, go for it". */
  'thumbs-up': 385 / 480,
  /** Looking through a magnifying glass: nothing found. */
  search: 440 / 480,
  /** Scratching his head beside a warning sign: something failed. */
  error: 410 / 480,
  /** Inside a progress ring: please wait. */
  loading: 478 / 480,
} as const;

export type Pose = keyof typeof POSES;

/**
 * Bear Bro, Gymo's mascot (made by scripts/render-brand.mjs). Decorative: the text next to him
 * carries the meaning, so screen readers skip him.
 */
export function Mascot({ pose, height = 120 }: { pose: Pose; height?: number }) {
  return (
    <img
      className="mascot"
      src={`/brand/bear/${pose}.webp`}
      alt=""
      aria-hidden="true"
      width={Math.round(height * POSES[pose])}
      height={height}
      decoding="async"
    />
  );
}

/** An empty list or screen: the bear, a short message, and optionally a button to fix it. */
export function EmptyState({ children, action, pose }: { children: ReactNode; action?: ReactNode; pose?: Pose }) {
  return (
    <div className={pose ? 'empty-state' : 'empty-state empty'}>
      {pose && <Mascot pose={pose} height={128} />}
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Shown while a screen loads. It fades in after a moment, so quick loads do not flash. */
export function LoadingState() {
  const { t } = useTranslation();
  return (
    <div className="empty-state loading-state" role="status">
      <Mascot pose="loading" height={144} />
      <p>{t('common.loading')}</p>
    </div>
  );
}

/** Shown when a screen could not load or stopped working. */
export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="empty-state" role="alert">
      <Mascot pose="error" height={144} />
      <h2>{t('oops.title')}</h2>
      <p>{t('oops.hint')}</p>
      <IonButton onClick={onRetry}>{t('oops.retry')}</IonButton>
    </div>
  );
}

/** Catches a crash while drawing any screen: the bear and a reload button instead of a blank page. */
export class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error: unknown) {
    reportError(error);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return <div className="full-screen-state"><ErrorState onRetry={() => window.location.reload()} /></div>;
  }
}
