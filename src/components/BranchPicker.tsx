import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import ChipButton from './ChipButton';
import { useBranchView } from '../lib/branches';

/**
 * A row of branch chips at the top of Home, Members and Reports. Hidden while the gym has one branch.
 * `all` false (the check-in QR) leaves out "All branches": a QR belongs to one branch.
 */
export default function BranchPicker({ all = true, value, onChange }: {
  all?: boolean;
  /** For a picker with its own state; by default it sets the branch the whole app looks at. */
  value?: string | null;
  onChange?: (branch: string) => void;
}) {
  const { t } = useTranslation();
  const view = useBranchView();
  const row = useRef<HTMLDivElement>(null);
  const selected = value !== undefined ? value : view.current?.id ?? null;

  // The chosen chip may sit past the right edge (staff open on their own branch): bring it into view.
  useEffect(() => {
    const el = row.current;
    const chip = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chip) return;
    const left = chip.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    if (left < el.scrollLeft || left + chip.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = left - 16;
    }
  }, [selected, view.multi]);

  if (!view.multi) return null;
  const pick = (id: string | null) => (onChange && id ? onChange(id) : view.setCurrent(id));

  return (
    <div ref={row} className="chips chips-scroll branch-picker" role="group" aria-label={t('branch.pick')}>
      {all && <ChipButton selected={selected === null} onClick={() => pick(null)}>{t('branch.all')}</ChipButton>}
      {view.branches.map((b) => (
        <ChipButton key={b.id} selected={selected === b.id} onClick={() => pick(b.id)}>{b.name}</ChipButton>
      ))}
    </div>
  );
}
