/**
 * The admin app's demo: other gyms on Gymo, added to a fresh demo database so every part of the
 * dashboard has something to show. Only in the admin app; the gym app's demo has just its own gym.
 */
import { addDays } from '@gymo/lib/dates';
import type { Db, DemoGymStats, Gym, PlanId, SubscriptionPayment } from '@gymo/data/types';

const now = new Date();
const iso = (daysFromNow: number) => addDays(now, daysFromNow).toISOString();

/** A plain stand-in for a wallet screenshot on the demo's older payments to Gymo. */
const DEMO_PROOF = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640">'
  + '<rect width="360" height="640" fill="#f4f6f8"/><rect x="24" y="120" width="312" height="300" rx="20" fill="#fff"/>'
  + '<circle cx="180" cy="190" r="34" fill="#2e9e5b"/><path d="M164 190l11 11 22-24" stroke="#fff" stroke-width="7" fill="none"/>'
  + '<text x="180" y="270" font-family="Arial" font-size="22" text-anchor="middle" fill="#1f262d">Transfer successful</text>'
  + '<text x="180" y="310" font-family="Arial" font-size="16" text-anchor="middle" fill="#6b7480">Demo screenshot</text></svg>',
)}`;

/** Ks a month, as in the subscription_plans table. */
const PLAN_PRICE: Record<PlanId, number> = { starter: 30000, growth: 60000, multi: 120000 };

/**
 * [id, name, address, plan, on trial, paid until (days from now), owner, owner phone, joined (days ago),
 *  members, active members, last check-in (days ago, or null for none), Gymo payments as [days ago, months]].
 * Chosen so every part of the admin dashboard has something to show: one gym in each state, paid time
 * ending, quiet gyms and a gym near its plan's member limit.
 */
const OTHER_GYMS: [string, string, string, PlanId, boolean, number, string, string, number, number, number, number | null, [number, number][]][] = [
  ['gym_irontemple', 'Iron Temple', 'Sanchaung, Yangon', 'growth', false, 18, 'Ko Min Thu', '09 250 111 201', 170, 260, 228, 0,
    [[162, 1], [132, 1], [102, 1], [72, 1], [42, 1], [12, 1]]],
  ['gym_goldenfit', 'Golden Fitness', 'Chanayethazan, Mandalay', 'starter', false, 3, 'Daw Hnin Wai', '09 250 111 202', 120, 104, 95, 1,
    [[117, 1], [87, 1], [57, 1], [27, 1]]],
  ['gym_shwefit', 'Shwe Fit Club', 'Tamwe, Yangon', 'multi', false, 42, 'U Aung Ko', '09 250 111 203', 200, 540, 470, 0,
    [[168, 1], [138, 6]]],
  ['gym_beastmode', 'Beast Mode', 'Hlaing, Yangon', 'starter', false, -3, 'Ko Zay Yar', '09 250 111 204', 140, 70, 52, 2,
    [[123, 1], [93, 1], [63, 1], [33, 1]]],
  ['gym_lotus', 'Lotus Yoga & Gym', 'Taunggyi', 'starter', true, 5, 'Ma Thandar', '09 250 111 205', 25, 38, 30, 0, []],
  ['gym_titan', 'Titan Gym', 'Thanlyin', 'starter', true, 20, 'Ko Phyo Wai', '09 250 111 206', 10, 12, 10, null, []],
  ['gym_redline', 'Red Line Boxing', 'Kamaryut, Yangon', 'growth', false, 60, 'Ko Kaung Htet', '09 250 111 207', 160, 180, 120, 19,
    [[120, 3], [30, 3]]],
  ['gym_oldtown', 'Old Town Gym', 'Pathein', 'starter', false, -20, 'U Tin Win', '09 250 111 208', 190, 45, 10, 25,
    [[170, 1], [140, 1], [110, 1], [80, 1], [50, 1]]],
  ['gym_nova', 'Nova Fitness', 'Mawlamyine', 'starter', true, -2, 'Ma Su Myat', '09 250 111 209', 32, 20, 15, 4, []],
];

/** Adds the other gyms, their owners and their payments to Gymo to a fresh demo database. */
export function addOtherGyms(db: Db) {
  const stats: Record<string, DemoGymStats> = {};
  const payments: SubscriptionPayment[] = [];
  OTHER_GYMS.forEach(([id, name, address, plan, onTrial, paidDays, owner, ownerPhone, joined, members, active, lastVisit, paid], k) => {
    const gym: Gym = {
      id, name, address, plan, onTrial, paidUntil: iso(paidDays),
      joinCode: `DEMO${k + 1}`, phone: ownerPhone, pricing: [{ months: 1, price: 40000 }],
    };
    db.gyms.push(gym);
    // Each gym's owner has an account, so "Reset owner password" works in the demo.
    db.users.push({ id: `u_${id}`, gymId: id, role: 'owner', name: owner, phone: ownerPhone, createdAt: iso(-joined), appLinked: true });
    stats[id] = {
      ownerName: owner, ownerPhone, createdAt: iso(-joined), members, activeMembers: active,
      lastCheckIn: lastVisit === null ? undefined : iso(-lastVisit),
    };
    paid.forEach(([daysAgo, months], j) => payments.push({
      id: `sp_${id}_${j}`, gymId: id, plan, months, amount: PLAN_PRICE[plan] * months,
      method: j % 2 ? 'wavepay' : 'kbzpay', transactionNo: `01${String(k * 100 + j).padStart(4, '0')}77${String(daysAgo).padStart(3, '0')}`,
      proof: DEMO_PROOF, status: 'approved', createdAt: iso(-daysAgo - 1), decidedAt: iso(-daysAgo),
    }));
  });
  // Two payments waiting for the Gymo team: a late gym paying again, and a trial gym choosing a plan.
  payments.push(
    {
      id: 'sp_gym_beastmode_wait', gymId: 'gym_beastmode', plan: 'starter', months: 1, amount: PLAN_PRICE.starter,
      method: 'kbzpay', transactionNo: '0100 3984 5521', proof: DEMO_PROOF, status: 'pending', createdAt: iso(0),
    },
    {
      id: 'sp_gym_nova_wait', gymId: 'gym_nova', plan: 'growth', months: 3, amount: PLAN_PRICE.growth * 3,
      method: 'wavepay', transactionNo: '7702 1180 4416', proof: DEMO_PROOF, status: 'pending', createdAt: iso(-1),
    },
  );
  db.demoGymStats = stats;
  db.subscriptionPayments = [...(db.subscriptionPayments ?? []), ...payments];
}
