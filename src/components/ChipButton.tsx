import { IonChip } from '@ionic/react';
import type { KeyboardEvent, ReactNode } from 'react';

/**
 * A tappable chip that screen readers and keyboards treat as a button: Ionic's chip has no role
 * and cannot be reached with Tab. In a filter or choice row pass `selected`: the chosen chip is
 * orange and announced as pressed. Without `selected` it is a plain action chip (e.g. "+1 week").
 */
export default function ChipButton({
  selected, onClick, children,
}: { selected?: boolean; onClick: () => void; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); // Space would also scroll the page.
      onClick();
    }
  };
  return (
    <IonChip
      role="button"
      tabIndex={0}
      // As text: React writes `true` on a web component as an empty attribute, which means nothing.
      aria-pressed={selected === undefined ? undefined : String(selected) as 'true' | 'false'}
      color={selected === undefined ? undefined : selected ? 'primary' : 'medium'}
      outline={!selected}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {children}
    </IonChip>
  );
}
