import { IonIcon } from '@ionic/react';
import type { ReactNode } from 'react';

export type Tone = 'orange' | 'green' | 'amber' | 'purple' | 'blue' | 'gray' | 'red';

/** White icon on a small colored rounded square, like the rows in iOS Settings. Decorative. */
export function IconTile({ icon, tone, slot }: { icon: string; tone: Tone; slot?: string }) {
  return (
    <span slot={slot} className={`icon-tile tone-${tone}`} aria-hidden="true">
      <IonIcon icon={icon} />
    </span>
  );
}

/** One number with an icon and label, like the tiles in Apple Health. Goes inside `.stats`. */
export function StatTile({ icon, tone, value, label }: { icon: string; tone: Tone; value: ReactNode; label: string }) {
  return (
    <div className="stat stat-tile">
      <div className="stat-value">{value}</div>
      <div className="stat-label">
        <IconTile icon={icon} tone={tone} />
        {label}
      </div>
    </div>
  );
}

/** "185,000 Ks" with a small unit, always on one line. */
export function Money({ text }: { text: string }) {
  const [amount, unit] = text.split(' ');
  return (
    <span className={amount.length > 9 ? 'money long' : 'money'}>
      {amount} <small>{unit}</small>
    </span>
  );
}

/** Section title with an optional button at the end of the same line. */
export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="section-head">
      <h2 className="section-title">{title}</h2>
      {children}
    </div>
  );
}
