import { addDays, todayKey } from '../lib/dates';
import type { Db, DemoGymStats, Exercise, Gym, PlanId, SubscriptionPayment } from './types';

const GYM = 'gym_powerhouse';
const now = new Date();
const iso = (daysFromNow: number) => addDays(now, daysFromNow).toISOString();

const ex = (id: string, name: string, nameMy: string, muscle: Exercise['muscle']): Exercise => ({
  id,
  gymId: GYM,
  name,
  nameMy,
  muscle,
});

/** Days ago each member visited, matching supabase/seed.sql. */
const PAST_VISITS: Record<string, number[]> = {
  u_thiri: [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26, 29, 31],
  u_htet: [2, 5, 9, 12, 16, 23],
  u_paing: [9, 12, 20, 27],
  u_sumyat: [3, 10, 17],
  u_naylin: [1, 2, 4, 6, 7, 9],
  u_thura: [1, 2, 3],
  u_eimon: [4, 8],
};

/**
 * Past workouts with the weights lifted, so "last time" and personal bests have something to show.
 * [member, plan, days ago (a visit day), plan day, kg by exercise]. Same rows as supabase/seed.sql.
 */
const PAST_WORKOUTS: [string, string, number, number, Record<string, number>][] = [
  ['u_thiri', 'plan_fullbody', 19, 1, { ex_deadlift: 40, ex_ohp: 12.5, ex_lunge: 8 }],
  ['u_thiri', 'plan_fullbody', 17, 2, {}],
  ['u_thiri', 'plan_fullbody', 15, 0, { ex_squat: 30, ex_bench: 20, ex_row: 20 }],
  ['u_thiri', 'plan_fullbody', 12, 1, { ex_deadlift: 45, ex_ohp: 15, ex_lunge: 10 }],
  ['u_thiri', 'plan_fullbody', 10, 2, {}],
  ['u_thiri', 'plan_fullbody', 8, 0, { ex_squat: 32.5, ex_bench: 22.5, ex_row: 22.5 }],
  ['u_thiri', 'plan_fullbody', 5, 1, { ex_deadlift: 47.5, ex_ohp: 15, ex_lunge: 10 }],
  ['u_thiri', 'plan_fullbody', 3, 2, {}],
  ['u_thiri', 'plan_fullbody', 1, 0, { ex_squat: 35, ex_bench: 22.5, ex_row: 25 }],
  ['u_htet', 'plan_ppl', 23, 0, { ex_bench: 70, ex_ohp: 40 }],
  ['u_htet', 'plan_ppl', 16, 1, { ex_deadlift: 100, ex_row: 60, ex_curl: 12 }],
  ['u_htet', 'plan_ppl', 12, 2, { ex_squat: 85, ex_lunge: 16 }],
  ['u_htet', 'plan_ppl', 9, 0, { ex_bench: 75, ex_ohp: 42.5 }],
  ['u_htet', 'plan_ppl', 5, 1, { ex_deadlift: 105, ex_row: 62.5, ex_curl: 14 }],
  ['u_htet', 'plan_ppl', 2, 2, { ex_squat: 90, ex_lunge: 18 }],
];

/** Hours of a typical gym day: early morning, lunch, after work. Same pattern as supabase/seed.sql. */
const VISIT_HOURS = [6, 6, 7, 7, 8, 12, 17, 17, 18, 18, 18, 19, 19, 20];
const visitAt = (daysAgo: number, k: number) => {
  const d = addDays(now, -daysAgo);
  d.setHours(VISIT_HOURS[(daysAgo * 3 + k) % VISIT_HOURS.length], (daysAgo * 7) % 50, 0, 0);
  return d.toISOString();
};

/** Demo data for one gym so every screen has something to show before a backend exists. */
export function createSeed(): Db {
  const db: Db = {
    gyms: [
      {
        id: GYM,
        name: 'Power House Gym',
        joinCode: 'POWER1',
        phone: '09 123 456 789',
        address: 'Bahan, Yangon',
        plan: 'starter', onTrial: true, paidUntil: iso(23),
        hours: [
          ...Array(5).fill({ open: '05:30', close: '21:30' }),
          { open: '06:00', close: '20:00' },
          { open: '07:00', close: '12:00' },
        ],
        pricing: [
          { months: 1, price: 50000 },
          { months: 3, price: 135000 },
          { months: 6, price: 250000 },
          { months: 12, price: 450000 },
        ],
      },
    ],
    users: [
      { id: 'u_owner', gymId: GYM, role: 'owner', name: 'Ko Zaw', phone: '09 123 456 789', createdAt: iso(-200) },
      // Front-desk staff. Same as supabase/seed.sql.
      {
        id: 'u_hnin', gymId: GYM, role: 'staff', name: 'Ma Hnin', phone: '09 450 888 999', createdAt: iso(-150),
        membershipEnd: null, planId: null, planDay: 0,
      },
      {
        id: 'u_thiri', gymId: GYM, role: 'member', name: 'Ma Thiri', phone: '09 250 111 222', createdAt: iso(-90), appLinked: true,
        membershipEnd: iso(42), planId: 'plan_fullbody', planDay: 1, goal: 'Lose 5 kg before Thingyan',
        goalWeightKg: 55, heightCm: 158,
      },
      {
        id: 'u_htet', gymId: GYM, role: 'member', name: 'Ko Htet', phone: '09 420 333 444', createdAt: iso(-60), appLinked: true,
        membershipEnd: iso(3), planId: 'plan_ppl', planDay: 0, goal: 'Bench 80 kg', goalWeightKg: 75, heightCm: 172,
      },
      {
        id: 'u_paing', gymId: GYM, role: 'member', name: 'Aung Paing', phone: '09 790 555 666', createdAt: iso(-40), appLinked: true,
        membershipEnd: iso(-5), planId: 'plan_fullbody', planDay: 2, heightCm: 168,
      },
      {
        id: 'u_sumyat', gymId: GYM, role: 'member', name: 'Su Myat', phone: '09 960 777 888', createdAt: iso(-20),
        membershipEnd: iso(6), planId: null, planDay: 0, heightCm: 160,
      },
      {
        id: 'u_naylin', gymId: GYM, role: 'member', name: 'Nay Lin', phone: '09 455 999 000', createdAt: iso(-10),
        membershipEnd: iso(150), planId: 'plan_ppl', planDay: 1, goal: 'Gain 4 kg muscle', heightCm: 175,
      },
      {
        id: 'u_thura', gymId: GYM, role: 'member', name: 'Thura', phone: '09 430 222 111', createdAt: iso(-4),
        membershipEnd: iso(26), planId: 'plan_fullbody', planDay: 0, heightCm: 170,
      },
      {
        id: 'u_eimon', gymId: GYM, role: 'member', name: 'Ei Mon', phone: '09 795 444 333', createdAt: iso(-10),
        membershipEnd: iso(80), planId: null, planDay: 0, goal: 'Run 5 km without stopping', heightCm: 155,
        // Paused 3 days ago for 14 days. Same as supabase/seed.sql.
        pausedUntil: todayKey(addDays(now, 10)),
      },
    ],
    payments: [
      { id: 'p1', gymId: GYM, memberId: 'u_thiri', amount: 135000, method: 'kbzpay', months: 3, paidAt: iso(-48) },
      { id: 'p2', gymId: GYM, memberId: 'u_htet', amount: 50000, method: 'cash', months: 1, paidAt: iso(-27) },
      { id: 'p3', gymId: GYM, memberId: 'u_sumyat', amount: 50000, method: 'wavepay', months: 1, paidAt: iso(-24) },
      { id: 'p4', gymId: GYM, memberId: 'u_naylin', amount: 250000, method: 'kbzpay', months: 6, paidAt: iso(-30) },
      { id: 'p5', gymId: GYM, memberId: 'u_thura', amount: 50000, method: 'kbzpay', months: 1, paidAt: iso(-4) },
      { id: 'p6', gymId: GYM, memberId: 'u_eimon', amount: 135000, method: 'wavepay', months: 3, paidAt: iso(-10) },
    ],
    exercises: [
      ex('ex_squat', 'Barbell Squat', 'ဘားဘဲလ် စကွပ်', 'legs'),
      ex('ex_bench', 'Bench Press', 'ဘင့်ချ် ပရက်စ်', 'chest'),
      ex('ex_deadlift', 'Deadlift', 'ဒက်လစ်ဖ်', 'back'),
      ex('ex_ohp', 'Overhead Press', 'ခေါင်းပေါ် တွန်းမ', 'shoulders'),
      ex('ex_row', 'Barbell Row', 'ဘားဘဲလ် ရိုး', 'back'),
      ex('ex_pullup', 'Pull-up', 'ချိတ်ဆွဲ', 'back'),
      ex('ex_pushup', 'Push-up', 'ပုရှ်အပ်', 'chest'),
      ex('ex_lunge', 'Walking Lunge', 'လမ်းလျှောက် လန့်ချ်', 'legs'),
      ex('ex_curl', 'Dumbbell Curl', 'ဒမ်ဘဲလ် ကာ', 'arms'),
      ex('ex_dips', 'Triceps Dips', 'ထရိုင်ဆက်ပ် ဒစ်', 'arms'),
      ex('ex_plank', 'Plank', 'ပလန့်ခ်', 'core'),
      ex('ex_treadmill', 'Treadmill Run', 'ပြေးစက်', 'cardio'),
    ],
    plans: [
      {
        id: 'plan_fullbody', gymId: GYM, name: 'Beginner Full Body', level: 'beginner',
        days: [
          { title: 'Day A', items: [
            { exerciseId: 'ex_squat', sets: 3, reps: '8-10' },
            { exerciseId: 'ex_bench', sets: 3, reps: '8-10' },
            { exerciseId: 'ex_row', sets: 3, reps: '10' },
            { exerciseId: 'ex_plank', sets: 3, reps: '30s' },
          ] },
          { title: 'Day B', items: [
            { exerciseId: 'ex_deadlift', sets: 3, reps: '5' },
            { exerciseId: 'ex_ohp', sets: 3, reps: '8' },
            { exerciseId: 'ex_pullup', sets: 3, reps: 'max' },
            { exerciseId: 'ex_lunge', sets: 3, reps: '12' },
          ] },
          { title: 'Cardio + Core', items: [
            { exerciseId: 'ex_treadmill', sets: 1, reps: '20 min' },
            { exerciseId: 'ex_plank', sets: 3, reps: '45s' },
            { exerciseId: 'ex_pushup', sets: 3, reps: '15' },
          ] },
        ],
      },
      {
        id: 'plan_ppl', gymId: GYM, name: 'Push / Pull / Legs', level: 'intermediate',
        days: [
          { title: 'Push', items: [
            { exerciseId: 'ex_bench', sets: 4, reps: '6-8' },
            { exerciseId: 'ex_ohp', sets: 3, reps: '8-10' },
            { exerciseId: 'ex_dips', sets: 3, reps: '10-12' },
          ] },
          { title: 'Pull', items: [
            { exerciseId: 'ex_deadlift', sets: 3, reps: '5' },
            { exerciseId: 'ex_pullup', sets: 4, reps: '8' },
            { exerciseId: 'ex_row', sets: 3, reps: '10' },
            { exerciseId: 'ex_curl', sets: 3, reps: '12' },
          ] },
          { title: 'Legs', items: [
            { exerciseId: 'ex_squat', sets: 4, reps: '6-8' },
            { exerciseId: 'ex_lunge', sets: 3, reps: '12' },
            { exerciseId: 'ex_plank', sets: 3, reps: '60s' },
          ] },
        ],
      },
    ],
    workoutLogs: [],
    bodyLogs: [
      { id: 'b1', memberId: 'u_thiri', date: iso(-42), weightKg: 61.5, waistCm: 80 },
      { id: 'b2', memberId: 'u_thiri', date: iso(-28), weightKg: 60.2, waistCm: 78 },
      { id: 'b3', memberId: 'u_thiri', date: iso(-14), weightKg: 59.4, waistCm: 77 },
      { id: 'b4', memberId: 'u_thiri', date: iso(-2), weightKg: 58.6, waistCm: 76 },
    ],
    foodLogs: [
      { id: 'f1', memberId: 'u_thiri', date: todayKey(), meal: 'breakfast', name: 'Mohinga', kcal: 450 },
    ],
    posts: [
      {
        id: 'post1', gymId: GYM, authorId: 'u_thiri', kind: 'progress', createdAt: iso(-0.1),
        text: '3 kg down in 6 weeks! 💪 Thank you Coach Zaw.', likes: ['u_htet', 'u_naylin'],
        comments: [{ id: 'c1', authorId: 'u_htet', text: 'Respect! 🔥', createdAt: iso(-0.05) }],
      },
      {
        id: 'post2', gymId: GYM, authorId: 'u_naylin', kind: 'food', createdAt: iso(-0.6),
        text: 'Lunch: rice, chicken curry, and lots of vegetables. High protein day.', likes: ['u_thiri'], comments: [],
      },
      {
        id: 'post3', gymId: GYM, authorId: 'u_htet', kind: 'goal', createdAt: iso(-2),
        text: 'Goal for this month: 80 kg bench press. Who wants to train with me?', likes: [], comments: [],
      },
    ],
    announcements: [
      {
        id: 'a1', gymId: GYM, title: 'New opening hours',
        body: 'From next week the gym opens 5:30 AM – 9:30 PM every day.', createdAt: iso(-1),
      },
    ],
    checkInCodes: { [GYM]: 'BAHAN234' },
    pauses: [{
      id: 'pz1', memberId: 'u_eimon', starts: todayKey(addDays(now, -3)), ends: todayKey(addDays(now, 10)), days: 14,
      reason: 'Visiting family in Mandalay', resumedOn: null, createdAt: iso(-3),
    }],
    // Same as supabase/seed.sql.
    reminders: [{ id: 'rm1', memberId: 'u_paing', sentBy: 'u_hnin', channel: 'viber', createdAt: iso(-1) }],
    // Same timetable as supabase/seed.sql.
    classes: ([
      ['06:30', 60, 'Boxing basics', 'Ko Zaw', [2, 4, 6]],
      ['18:00', 60, 'Aerobics', 'Ma Hnin', [1, 3, 5]],
      ['18:30', 45, 'Zumba', 'Ma Hnin', [2, 4]],
      ['08:00', 60, 'Yoga', 'Daw Khin', [6, 7]],
    ] as const).flatMap(([startsAt, minutes, name, coach, days]) =>
      days.map((weekday) => ({ id: `cl_${name}_${weekday}`, gymId: GYM, weekday, startsAt, minutes, name, coach }))),
    checkIns: [
      { id: 'ci1', gymId: GYM, memberId: 'u_thiri', at: iso(-0.2) },
      { id: 'ci2', gymId: GYM, memberId: 'u_naylin', at: iso(-0.15) },
      // Earlier visits (never today), for streaks and the monthly leaderboard.
      ...Object.entries(PAST_VISITS).flatMap(([memberId, days], k) =>
        days.map((d) => ({ id: `ci_${memberId}_${d}`, gymId: GYM, memberId, at: visitAt(d, k) }))),
    ],
  };
  db.workoutLogs = PAST_WORKOUTS.map(([memberId, planId, daysAgo, dayIndex, weights], i) => {
    const plan = db.plans.find((pl) => pl.id === planId)!;
    const k = Object.keys(PAST_VISITS).indexOf(memberId);
    // Finished about 45 minutes after that day's check-in.
    const doneAt = new Date(new Date(visitAt(daysAgo, k)).getTime() + 45 * 60_000).toISOString();
    return {
      id: `w${i + 1}`, memberId, planId, dayIndex, weights,
      completed: plan.days[dayIndex].items.map((it) => it.exerciseId), doneAt,
    };
  });
  addOtherGyms(db);
  return db;
}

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

/** The other gyms on Gymo, seen only in the Gymo admin console (localStorage "gymo-demo-admin"). */
function addOtherGyms(db: Db) {
  const stats: Record<string, DemoGymStats> = {};
  const payments: SubscriptionPayment[] = [];
  OTHER_GYMS.forEach(([id, name, address, plan, onTrial, paidDays, owner, ownerPhone, joined, members, active, lastVisit, paid], k) => {
    const gym: Gym = {
      id, name, address, plan, onTrial, paidUntil: iso(paidDays),
      joinCode: `DEMO${k + 1}`, phone: ownerPhone, pricing: [{ months: 1, price: 40000 }],
    };
    db.gyms.push(gym);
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
  db.demoGymStats = stats;
  db.subscriptionPayments = [...(db.subscriptionPayments ?? []), ...payments];
}
