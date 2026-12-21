import type { ReactNode } from 'react';

/** Aspect ratio of public/brand/mascot.webp, so its space is reserved before it loads (no layout jump). */
const RATIO = 572 / 333;

/**
 * Chinthe, Gymo's mascot. Decorative: the text next to it carries the meaning, so screen readers skip it.
 * New poses (cheering, eating, sleeping…) can be added as more files and a `pose` prop later.
 */
export function Mascot({ height = 120, className }: { height?: number; className?: string }) {
  return (
    <img
      className={`mascot${className ? ` ${className}` : ''}`}
      src="/brand/mascot.webp"
      alt=""
      aria-hidden="true"
      width={Math.round(height / RATIO)}
      height={height}
      decoding="async"
    />
  );
}

/** An empty list or screen: the mascot, a short message, and optionally a button to fix it. */
export function EmptyState({ children, action, mascot = true }: { children: ReactNode; action?: ReactNode; mascot?: boolean }) {
  return (
    <div className={mascot ? 'empty-state' : 'empty-state empty'}>
      {mascot && <Mascot height={96} />}
      <p>{children}</p>
      {action}
    </div>
  );
}
