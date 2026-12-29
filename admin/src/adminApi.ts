/**
 * The Gymo admin app's calls: confirm payments, look after gyms' plans, wallet accounts and the
 * support phone. Only here, so none of it is in the gym app. The server checks every call
 * (private.is_gymo_admin), so these work for Gymo admins only, whoever has the code.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@gymo/data/errors';
import type { Database } from '@gymo/data/database.types';
import { SUBSCRIPTION_PLANS, demoDb } from '@gymo/data/mockApi';
import { supabase } from '@gymo/data/supabase';
import { q, toGym, toSubscriptionPayment } from '@gymo/data/supabaseApi';
import type {
  AdminGym, AdminIncomeMonth, AdminPayment, PayTo, PaymentMethod, PlanId, PlatformAudience, PlatformMessage,
} from '@gymo/data/types';
import { addDays, addMonths } from '@gymo/lib/dates';
import { useSession } from '@gymo/store/session';

/** The offline demo: the demo gym's owner (09 123 456 789) is the Gymo admin. */
const demoAdminApi = {
  /** `userId` is the account just logged in, before it is saved in the session. */
  isGymoAdmin: async (userId?: string): Promise<boolean> => (userId ?? useSession.getState().userId) === 'u_owner',

  adminGyms: () =>
    demoDb.read((db) => db.gyms.map((g): AdminGym => {
      const people = db.users.filter((u) => u.gymId === g.id);
      const owner = people.find((u) => u.role === 'owner');
      const members = people.filter((u) => u.role === 'member');
      const visits = db.checkIns.filter((c) => c.gymId === g.id).map((c) => c.at).sort();
      const demo = db.demoGymStats?.[g.id];
      return {
        id: g.id, name: g.name, phone: g.phone, address: g.address,
        createdAt: owner?.createdAt ?? demo?.createdAt ?? new Date().toISOString(),
        plan: g.plan ?? 'starter', onTrial: g.onTrial ?? true, paidUntil: g.paidUntil ?? addDays(new Date(), 23).toISOString(),
        ownerName: owner?.name ?? demo?.ownerName, ownerPhone: owner?.phone ?? demo?.ownerPhone,
        members: demo?.members ?? members.length,
        activeMembers: demo?.activeMembers ?? members.filter((m) => m.membershipEnd && m.membershipEnd > new Date().toISOString()).length,
        lastCheckIn: demo ? demo.lastCheckIn : visits.at(-1),
        pending: (db.subscriptionPayments ?? []).some((p) => p.gymId === g.id && p.status === 'pending'),
      };
    })),

  adminPayments: () =>
    demoDb.read((db) => {
      const all = db.subscriptionPayments ?? [];
      return all.map((p): AdminPayment => {
        const gym = db.gyms.find((g) => g.id === p.gymId);
        const owner = db.users.find((u) => u.gymId === p.gymId && u.role === 'owner');
        const demo = p.gymId ? db.demoGymStats?.[p.gymId] : undefined;
        return {
          ...p, gymName: gym?.name ?? p.gymName ?? '', ownerName: owner?.name ?? demo?.ownerName, ownerPhone: owner?.phone ?? demo?.ownerPhone,
          sameNumber: !!p.transactionNo && all.some((x) => x.id !== p.id && x.transactionNo === p.transactionNo
            && (x.status === 'pending' || x.status === 'approved')),
        };
      }).sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || b.createdAt.localeCompare(a.createdAt));
    }),

  /** The last 12 months, oldest first, like public.admin_income_by_month() (here in the browser's time zone). */
  adminIncomeByMonth: () =>
    demoDb.read((db): AdminIncomeMonth[] => {
      const now = new Date();
      return Array.from({ length: 12 }, (_, i) => {
        const start = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
        const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
        const paid = (db.subscriptionPayments ?? []).filter((p) => p.status === 'approved' && p.decidedAt
          && new Date(p.decidedAt) >= start && new Date(p.decidedAt) < end);
        return {
          month: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`,
          amount: paid.reduce((sum, p) => sum + p.amount, 0),
          payments: paid.length,
        };
      });
    }),

  adminApprovePayment: (paymentId: string) =>
    demoDb.write((db) => {
      const pay = demoDb.must((db.subscriptionPayments ?? []).find((p) => p.id === paymentId && p.status === 'pending'));
      const gym = demoDb.must(db.gyms.find((g) => g.id === pay.gymId));
      pay.status = 'approved';
      pay.decidedAt = new Date().toISOString();
      const from = new Date(Math.max(new Date(gym.paidUntil ?? 0).getTime(), Date.now()));
      gym.plan = pay.plan;
      gym.onTrial = false;
      gym.paidUntil = addMonths(from, pay.months).toISOString();
      return gym;
    }),

  adminRejectPayment: (paymentId: string, reason: string) =>
    demoDb.write((db) => {
      if (!reason.trim() || reason.length > 300) throw new AppError('errors.invalidInput');
      const pay = demoDb.must((db.subscriptionPayments ?? []).find((p) => p.id === paymentId && p.status === 'pending'));
      pay.status = 'rejected';
      pay.note = reason.trim();
      pay.decidedAt = new Date().toISOString();
      return paymentId;
    }),

  adminSetGymSubscription: (gymId: string, input: { plan: PlanId; paidUntil: string; onTrial: boolean }) =>
    demoDb.write((db) => {
      if (!SUBSCRIPTION_PLANS.some((p) => p.id === input.plan) || new Date(input.paidUntil) > addDays(new Date(), 3 * 365)) {
        throw new AppError('errors.invalidInput');
      }
      return Object.assign(demoDb.must(db.gyms.find((g) => g.id === gymId)), input);
    }),

  adminSetPayTo: (account: PayTo) =>
    demoDb.write((db) => {
      const clean = { method: account.method, accountName: account.accountName.trim(), accountNo: account.accountNo.trim() };
      if (clean.method === 'cash' || !clean.accountName || clean.accountName.length > 80 || clean.accountNo.length < 4 || clean.accountNo.length > 40) {
        throw new AppError('errors.invalidInput');
      }
      db.payTo = [...(db.payTo ?? []).filter((p) => p.method !== clean.method), clean];
      return clean;
    }),

  adminSetSupportPhone: (phone: string) =>
    demoDb.write((db) => {
      const clean = phone.trim();
      if (clean && (clean.length < 6 || clean.length > 30)) throw new AppError('errors.invalidInput');
      db.supportPhone = clean || undefined;
    }),

  /** Gymo resets an owner's password to a one-time code. */
  adminResetOwnerPassword: (gymId: string) =>
    demoDb.write((db) => {
      const owner = demoDb.must(db.users.find((u) => u.gymId === gymId && u.role === 'owner'));
      owner.mustChangePassword = true;
      return String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
    }),

  adminRemovePayTo: (method: PaymentMethod) =>
    demoDb.write((db) => {
      db.payTo = (db.payTo ?? []).filter((p) => p.method !== method);
    }),

  /**
   * A message from Gymo to gym teams (owners and front desk), members or everyone, in one gym or in all.
   * It goes to each person's Notifications (and as a push on the phone apps). Returns how many it reached.
   */
  adminSendMessage: (audience: PlatformAudience, gymId: string | null, title: string, body: string) =>
    demoDb.write((db): number => {
      const t = title.trim();
      const b = body.trim();
      if (!['teams', 'members', 'everyone'].includes(audience) || !t || t.length > 120 || b.length > 1000) {
        throw new AppError('errors.invalidInput');
      }
      if (gymId) demoDb.must(db.gyms.find((g) => g.id === gymId));
      const people = db.users.filter((u) => (!gymId || u.gymId === gymId) && (u.role !== 'member' || u.appLinked));
      const teams = audience === 'members' ? [] : people.filter((u) => u.role !== 'member').map((u) => u.id);
      const members = audience === 'teams' ? [] : people.filter((u) => u.role === 'member').map((u) => u.id);
      demoDb.notify(db, teams, 'gymoMessage', { title: t, body: b, path: '/owner/notifications' });
      demoDb.notify(db, members, 'gymoMessage', { title: t, body: b, path: '/member/notifications' });
      const recipients = teams.length + members.length;
      db.platformMessages = [
        ...(db.platformMessages ?? []),
        { id: `pm_${Date.now()}`, audience, gymId: gymId ?? undefined, title: t, body: b, recipients, createdAt: new Date().toISOString() },
      ];
      return recipients;
    }),

  /** What the Gymo team sent, newest first. */
  adminMessages: () =>
    demoDb.read((db): PlatformMessage[] => (db.platformMessages ?? [])
      .map((m) => ({ ...m, gymName: m.gymId ? db.gyms.find((g) => g.id === m.gymId)?.name : undefined }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
};

export type AdminApi = typeof demoAdminApi;

function createSupabaseAdminApi(sb: SupabaseClient<Database>): AdminApi {
  return {
    isGymoAdmin: async (_userId?: string) => ((await sb.auth.getSession()).data.session ? q(sb.rpc('am_i_gymo_admin')) : false),

    adminGyms: async () =>
      (await q(sb.rpc('admin_gyms'))).map((r): AdminGym => ({
        id: r.id, name: r.name, phone: r.phone, address: r.address, createdAt: r.created_at, plan: r.plan as PlanId,
        onTrial: r.on_trial, paidUntil: r.paid_until, ownerName: r.owner_name ?? undefined, ownerPhone: r.owner_phone ?? undefined,
        members: r.members, activeMembers: r.active_members, lastCheckIn: r.last_check_in ?? undefined, pending: r.pending,
      })),

    adminPayments: async () =>
      (await q(sb.rpc('admin_subscription_payments'))).map((r): AdminPayment => ({
        ...toSubscriptionPayment({ ...r, requested_by: null }), gymName: r.gym_name, ownerName: r.owner_name ?? undefined,
        ownerPhone: r.owner_phone ?? undefined, sameNumber: r.same_number,
      })),

    adminIncomeByMonth: async () =>
      (await q(sb.rpc('admin_income_by_month'))).map((r) => ({ month: r.month, amount: Number(r.amount), payments: r.payments })),

    adminApprovePayment: async (paymentId) => toGym(await q(sb.rpc('admin_approve_payment', { payment_id: paymentId }).single())),

    adminRejectPayment: async (paymentId, reason) => q(sb.rpc('admin_reject_payment', { payment_id: paymentId, reason })),

    adminSetGymSubscription: async (gymId, input) =>
      toGym(await q(sb.rpc('admin_set_gym_subscription', {
        gym: gymId, plan: input.plan, paid_until: input.paidUntil, on_trial: input.onTrial,
      }).single())),

    adminSetPayTo: async (account) => {
      const r = await q(sb.rpc('admin_set_pay_to', {
        method: account.method, account_name: account.accountName, account_no: account.accountNo,
      }));
      return { method: r.method, accountName: r.account_name, accountNo: r.account_no };
    },

    adminSetSupportPhone: async (phone) => {
      await q(sb.rpc('admin_set_support_phone', { phone }));
    },

    adminResetOwnerPassword: async (gymId) => q(sb.rpc('admin_reset_owner_password', { gym: gymId })),

    adminRemovePayTo: async (method) => {
      await q(sb.rpc('admin_remove_pay_to', { method }));
    },

    adminSendMessage: async (audience, gymId, title, body) =>
      q(sb.rpc('admin_send_message', { audience, gym: gymId as string, title: title.trim(), body: body.trim() })),

    adminMessages: async () =>
      (await q(sb.rpc('admin_messages'))).map((r): PlatformMessage => ({
        id: r.id, audience: r.audience as PlatformAudience, gymId: r.gym_id ?? undefined, gymName: r.gym_name ?? undefined,
        title: r.title, body: r.body, recipients: r.recipients, createdAt: r.created_at,
      })),
  };
}

export const adminApi: AdminApi = supabase ? createSupabaseAdminApi(supabase) : demoAdminApi;
