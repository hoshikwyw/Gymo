/**
 * Which branch the owner or front desk is looking at, and where their actions count.
 *
 * With one branch nothing changes anywhere. With several, Home, Members and Reports show one branch
 * or all of them (BranchPicker). Front-desk staff start on their own branch, the owner on all.
 * A membership works at every branch, so every member can still be found from "All branches".
 */
import { useBranches, useMe } from '../data/queries';
import type { Branch } from '../data/types';
import { useSession } from '../store/session';

export function useBranchView() {
  const { data: branches = [] } = useBranches();
  const { data: me } = useMe();
  const stored = useSession((s) => s.branchView);
  const setBranchView = useSession((s) => s.setBranchView);
  const multi = branches.length > 1;
  const find = (id?: string | null) => branches.find((b) => b.id === id) ?? null;

  // null: all branches. Staff start on theirs, the owner on all.
  const current: Branch | null = !multi ? null
    : stored === 'all' ? null
      : find(stored) ?? (me?.role === 'staff' ? find(me.branchId) : null);

  return {
    branches,
    /** True when the gym has more than one branch: only then is anything about branches shown. */
    multi,
    current,
    /** null shows all branches. */
    setCurrent: (branch: string | null) => setBranchView(branch ?? 'all'),
    /** Whether a member, payment or visit belongs in the current view. */
    inView: (x: { branchId?: string | null }) => !current || x.branchId === current.id,
    /** Where a payment, check-in or new member counts: the branch in view, else the person's own (the server decides when undefined). */
    at: current?.id ?? (me?.role === 'staff' ? me.branchId ?? undefined : undefined),
    nameOf: (id?: string | null) => find(id)?.name ?? '',
  };
}
