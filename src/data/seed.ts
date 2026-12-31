import { addDays, shiftMonth, todayKey } from '../lib/dates';
import { rentalUntil } from '../lib/lockers';
import type { Db, Exercise, Lead, LeadSource, LeadStatus } from './types';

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
  u_sumyat: [11, 18, 25], // stopped coming: on Home > Not coming lately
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
/** A day of the next Thingyan (13 to 16 April). */
const thingyan = (day: number) => `${now.getMonth() < 3 || (now.getMonth() === 3 && now.getDate() < 13) ? now.getFullYear() : now.getFullYear() + 1}-04-${day}`;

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
        plan: 'starter', onTrial: true, paidUntil: iso(23), referralDays: 7,
        comeback: { kind: 'days', value: 7, until: todayKey(addDays(now, 20)) },
        dayPasses: [{ name: 'Day pass', visits: 1, days: 1, price: 5000 }, { name: '10 visits', visits: 10, days: 60, price: 40000 }],
        allowOwing: true,
        guestPasses: 2,
        birthdayGiftDays: 7,
        lockerPrice: 10000,
        familyPricing: [
          { people: 2, months: 1, price: 90000 }, { people: 2, months: 3, price: 250000 }, { people: 3, months: 1, price: 130000 },
        ],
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
        goalWeightKg: 55, heightCm: 158, referralCode: 'THIRI7',
      },
      {
        id: 'u_htet', gymId: GYM, role: 'member', name: 'Ko Htet', phone: '09 420 333 444', createdAt: iso(-60), appLinked: true,
        membershipEnd: iso(3), planId: 'plan_ppl', planDay: 0, goal: 'Bench 80 kg', goalWeightKg: 75, heightCm: 172, referralCode: 'HTET42',
        avatar: 'face:doodles/sunglasses:#108DFB',
      },
      {
        id: 'u_paing', gymId: GYM, role: 'member', name: 'Aung Paing', phone: '09 790 555 666', createdAt: iso(-40), appLinked: true,
        membershipEnd: iso(-5), planId: 'plan_fullbody', planDay: 2, heightCm: 168, avatar: 'face:profiles/grey-ball-cap:#BF8457',
      },
      {
        id: 'u_sumyat', gymId: GYM, role: 'member', name: 'Su Myat', phone: '09 960 777 888', createdAt: iso(-20),
        membershipEnd: iso(6), planId: null, planDay: 0, heightCm: 160,
        // Her birthday is today: the desk sees it under Birthdays and milestones.
        birthMonth: now.getMonth() + 1, birthDay: now.getDate(),
      },
      {
        id: 'u_naylin', gymId: GYM, role: 'member', name: 'Nay Lin', phone: '09 455 999 000', createdAt: iso(-10),
        membershipEnd: iso(150), planId: 'plan_ppl', planDay: 1, goal: 'Gain 4 kg muscle', heightCm: 175,
        // Ma Thiri brought him; she got 7 free days when he paid.
        referredBy: 'u_thiri', referralCode: 'NAYLN5',
      },
      {
        id: 'u_thura', gymId: GYM, role: 'member', name: 'Thura', phone: '09 430 222 111', createdAt: iso(-4),
        membershipEnd: iso(26), planId: 'plan_fullbody', planDay: 0, heightCm: 170,
        birthMonth: addDays(now, 2).getMonth() + 1, birthDay: addDays(now, 2).getDate(),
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
      // Thura paid 30,000 of 50,000 and 5,000 more since: he still owes 15,000.
      { id: 'p5', gymId: GYM, memberId: 'u_thura', amount: 30000, method: 'kbzpay', months: 1, paidAt: iso(-4), owed: 20000 },
      { id: 'p5b', gymId: GYM, memberId: 'u_thura', amount: 5000, method: 'kbzpay', paysOff: 'p5', paidAt: iso(-2), transactionNo: '01003984021955' },
      { id: 'p6', gymId: GYM, memberId: 'u_eimon', amount: 135000, method: 'wavepay', months: 3, paidAt: iso(-10) },
      // Locker rent (see db.lockerRentals): Ma Thiri 3 months, Ko Htet 2 months ending in a few days.
      { id: 'pl1', gymId: GYM, memberId: 'u_thiri', amount: 30000, method: 'kbzpay', lockerMonths: 3, paidAt: iso(-40), transactionNo: '01003984027311' },
      { id: 'pl2', gymId: GYM, memberId: 'u_htet', amount: 20000, method: 'wavepay', lockerMonths: 2, paidAt: iso(-58), transactionNo: '7200418833' },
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
        body: 'From next week the gym opens 5:30 AM – 9:30 PM every day.', createdAt: iso(-1), audience: 'everyone',
      },
    ],
    // What people were sent: from the gym, and one message from the Gymo team to everyone.
    notifications: [
      ...(['u_thiri', 'u_htet', 'u_paing', 'u_hnin'] as const).map((profileId) => ({
        id: `nt_a1_${profileId}`, profileId, kind: 'announcement', sender: 'gym' as const, createdAt: iso(-1),
        data: {
          title: 'New opening hours', body: 'From next week the gym opens 5:30 AM – 9:30 PM every day.', announcement_id: 'a1',
          path: profileId === 'u_hnin' ? '/owner/more' : '/member/today',
        },
      })),
      ...(['u_owner', 'u_hnin', 'u_thiri', 'u_htet', 'u_paing'] as const).map((profileId) => ({
        id: `nt_gymo1_${profileId}`, profileId, kind: 'gymoMessage', sender: 'gymo' as const, createdAt: iso(-0.5),
        data: {
          title: 'New in Gymo: the leaderboard',
          body: 'See who came to the gym the most days this week, month and year. Find it in Community.',
          path: profileId === 'u_owner' || profileId === 'u_hnin' ? '/owner/notifications' : '/member/notifications',
        },
      })),
      {
        id: 'nt_renew_thiri', profileId: 'u_thiri', kind: 'renewed', sender: 'gym' as const, createdAt: iso(-20), readAt: iso(-20),
        data: { date: todayKey(addDays(now, 42)), owed: 0, path: '/member/me' },
      },
    ],
    platformMessages: [{
      id: 'pm1', audience: 'everyone' as const, title: 'New in Gymo: the leaderboard',
      body: 'See who came to the gym the most days this week, month and year. Find it in Community.', recipients: 5, createdAt: iso(-0.5),
    }],
    checkInCodes: { [GYM]: 'BAHAN234' },
    pauses: [{
      id: 'pz1', memberId: 'u_eimon', starts: todayKey(addDays(now, -3)), ends: todayKey(addDays(now, 10)), days: 14,
      reason: 'Visiting family in Mandalay', resumedOn: null, createdAt: iso(-3),
    }],
    // A power cut that is over (its day already added) and Thingyan, the next water festival.
    // Feedback: praise the owner answered, a complaint sent without a name and a suggestion, both to answer.
    feedback: [
      {
        id: 'fb_mats', gymId: GYM, memberId: 'u_thiri', kind: 'praise' as const, rating: 5, text: 'The new mats are great, thank you!',
        anonymous: false, reply: 'Thank you, Ma Thiri! See you tomorrow.', repliedAt: iso(-8), createdAt: iso(-9),
      },
      {
        id: 'fb_showers', gymId: GYM, memberId: 'u_htet', kind: 'complaint' as const, rating: 2, text: 'The showers are cold in the morning.',
        anonymous: true, reply: null, repliedAt: null, createdAt: iso(-1),
      },
      {
        id: 'fb_early', gymId: GYM, memberId: 'u_paing', kind: 'suggestion' as const, rating: 4, text: 'Could you open at 5 am?',
        anonymous: false, reply: null, repliedAt: null, createdAt: iso(-0.3),
      },
    ],
    // People who asked about the gym: one to call today, one late, one later, one who said no, and Thura, who joined.
    leads: (() => {
      const lead = (id: string, name: string, phone: string, source: LeadSource, note: string, status: LeadStatus, follow: number | null, made: number, extra: Partial<Lead> = {}): Lead => ({
        id, gymId: GYM, branchId: `br_${GYM}`, name, phone, source, note, status, followUp: follow === null ? null : todayKey(addDays(now, follow)),
        memberId: null, contactedAt: null, closedAt: null, createdBy: 'u_hnin', createdAt: iso(-made), ...extra,
      });
      return [
        lead('ld_min', 'Ko Min Khant', '09 777 100 200', 'facebook', 'Asked about the student price', 'new', 0, 1),
        lead('ld_ei', 'Ma Ei Phyu', '09 777 300 400', 'walkin', 'Evenings only, wants a trainer', 'contacted', -1, 4, { contactedAt: iso(-3) }),
        lead('ld_zaw', 'Zaw Lin', '09 777 500 600', 'friend', 'Friend of Ko Htet', 'new', 3, 0.2),
        lead('ld_hla', 'Hla Hla', '09 777 700 800', 'phone', 'Too far from home', 'lost', null, 10, { closedAt: iso(-5) }),
        lead('ld_thura', 'Thura', '09 430 222 111', 'viber', '', 'joined', null, 6, { memberId: 'u_thura', closedAt: iso(-4) }),
      ];
    })(),
    closures: [
      {
        id: 'cl_power', gymId: GYM, starts: todayKey(addDays(now, -12)), ends: todayKey(addDays(now, -12)), kind: 'power' as const,
        reason: '', extend: true, appliedAt: iso(-12), createdAt: iso(-13),
        extensions: [{ memberId: 'u_thiri', days: 1 }, { memberId: 'u_htet', days: 1 }],
      },
      {
        id: 'cl_thingyan', gymId: GYM, starts: thingyan(13), ends: thingyan(16), kind: 'holiday' as const,
        reason: 'Thingyan water festival', extend: true, appliedAt: null, createdAt: iso(-2), extensions: [],
      },
    ],
    // A challenge running now (Ma Thiri is part way) and a finished one two members earned the badge for.
    challenges: [
      { id: 'ch_12days', gymId: GYM, title: 'Come 12 days', goal: 12, starts: todayKey(addDays(now, -20)), ends: todayKey(addDays(now, 9)), icon: 'trophy' as const, createdAt: iso(-21) },
      { id: 'ch_starter', gymId: GYM, title: 'Starter: 6 days', goal: 6, starts: todayKey(addDays(now, -60)), ends: todayKey(addDays(now, -31)), icon: 'medal' as const, createdAt: iso(-61) },
    ],
    badges: [
      { challengeId: 'ch_starter', memberId: 'u_thiri', earnedAt: iso(-45) },
      { challengeId: 'ch_starter', memberId: 'u_htet', earnedAt: iso(-40) },
    ],
    // A promo code running now (members type it when renewing in the app) and a sale that ended.
    discounts: [
      { id: 'dc_newyear', gymId: GYM, name: 'New Year', code: 'NEWYEAR', kind: 'percent' as const, value: 20, starts: todayKey(addDays(now, -3)),
        ends: todayKey(addDays(now, 14)), maxUses: 30, stoppedAt: null, createdAt: iso(-4) },
      { id: 'dc_opening', gymId: GYM, name: 'Opening week', code: null, kind: 'amount' as const, value: 5000, starts: todayKey(addDays(now, -60)),
        ends: todayKey(addDays(now, -54)), maxUses: null, stoppedAt: null, createdAt: iso(-61) },
    ],
    // Ma Thiri invited a friend who has not come yet; Ko Htet's friend came last week.
    guestPasses: [
      { id: 'gp_myo', gymId: GYM, memberId: 'u_thiri', name: 'Ko Myo', phone: '09 777 900 100', expiresOn: todayKey(addDays(now, 5)),
        usedAt: null, usedBy: null, branchId: null, leadId: null, createdAt: iso(-1) },
      { id: 'gp_thant', gymId: GYM, memberId: 'u_htet', name: 'Thant Zin', phone: '09 777 900 200', expiresOn: todayKey(addDays(now, -3)),
        usedAt: iso(-7), usedBy: 'u_hnin', branchId: `br_${GYM}`, leadId: null, createdAt: iso(-9) },
    ],
    // Same as supabase/seed.sql.
    reminders: [{ id: 'rm1', memberId: 'u_paing', sentBy: 'u_hnin', channel: 'viber', createdAt: iso(-1) }],
    // Same timetable as supabase/seed.sql.
    // Where members pay when they renew in the app.
    gymPayTo: [
      { gymId: GYM, method: 'kbzpay', accountName: 'Power House Gym', accountNo: '09 123 456 789' },
      { gymId: GYM, method: 'wavepay', accountName: 'Ko Zaw', accountNo: '09 123 456 789' },
    ],
    // Spots: members book these in the app; Aerobics is walk-in.
    classes: ([
      ['06:30', 60, 'Boxing basics', 'Ko Zaw', [2, 4, 6], 12],
      ['18:00', 60, 'Aerobics', 'Ma Hnin', [1, 3, 5], null],
      ['18:30', 45, 'Zumba', 'Ma Hnin', [2, 4], 20],
      ['08:00', 60, 'Yoga', 'Daw Khin', [6, 7], 8],
    ] as const).flatMap(([startsAt, minutes, name, coach, days, spots]) =>
      days.map((weekday) => ({ id: `cl_${name}_${weekday}`, gymId: GYM, weekday, startsAt, minutes, name, coach, spots }))),
    checkIns: [
      { id: 'ci1', gymId: GYM, memberId: 'u_thiri', at: iso(-0.2) },
      // Nay Lin's account checked in today from a phone it never used: on Home > Shared accounts?
      { id: 'ci2', gymId: GYM, memberId: 'u_naylin', at: iso(-0.15), deviceId: 'demo-phone-friend', newPhone: true },
      // Earlier visits (never today), for streaks and the monthly leaderboard. Nay Lin's from his own phone.
      ...Object.entries(PAST_VISITS).flatMap(([memberId, days], k) =>
        days.map((d) => ({
          id: `ci_${memberId}_${d}`, gymId: GYM, memberId, at: visitAt(d, k),
          ...(memberId === 'u_naylin' && { deviceId: 'demo-phone-naylin' }),
        }))),
      // Ko Htet's visits from before: with them his latest visit (2 days ago) was his 50th.
      ...Array.from({ length: 50 - PAST_VISITS.u_htet.length }, (_, i) => ({
        id: `ci_htet_old_${i}`, gymId: GYM, memberId: 'u_htet', at: visitAt(120 + i * 3, 1),
      })),
      // Visits by members who have since left, on this weekday in the last four weeks, so "How busy is it now"
      // has usual hours to show. They count for the gym, not for anyone's streak or the leaderboard.
      ...[7, 14, 21, 28].flatMap((d) => VISIT_HOURS.map((hour, k) => {
        const at = addDays(now, -d);
        at.setHours(hour, (k * 13 + d) % 60, 0, 0);
        return { id: `ci_left_${d}_${k}`, gymId: GYM, memberId: null, branchId: `br_${GYM}`, at: at.toISOString() };
      })),
    ],
  };
  // Demo only: a small gym's costs, this month and last. Rent comes every month on the 1st.
  const thisMonth = todayKey(now).slice(0, 7);
  const lastMonth = shiftMonth(thisMonth, -1);
  // A day of the month, but never after today.
  const on = (month: string, day: number) => {
    const key = `${month}-${String(day).padStart(2, '0')}`;
    return key > todayKey(now) ? todayKey(now) : key;
  };
  db.recurringExpenses = [
    { id: 'rx_rent', gymId: GYM, branchId: null, category: 'rent', amount: 250000, note: 'Shop rent', day: 1, lastMonth: `${thisMonth}-01` },
  ];
  db.expenses = ([
    [lastMonth, 1, 'rent', 250000, 'Shop rent', 'rx_rent'], [lastMonth, 6, 'electricity', 65000, '', null], [lastMonth, 15, 'fuel', 40000, '', null],
    [thisMonth, 1, 'rent', 250000, 'Shop rent', 'rx_rent'], [thisMonth, 6, 'electricity', 70000, '', null], [thisMonth, 12, 'fuel', 35000, 'Power cuts', null],
  ] as const).map(([month, day, category, amount, note, recurringId], i) => ({
    id: `ex${i + 1}`, gymId: GYM, branchId: null, category, amount, spentOn: on(month, day), note, recurringId, createdAt: iso(-1),
  }));

  // Personal training: the same packs as supabase/seed.sql. Demo only: Ma Thiri bought 10 sessions
  // with Ko Zaw 20 days ago and has used 3.
  db.ptPackages = [
    { id: 'ptk_10', gymId: GYM, name: '10 sessions', sessions: 10, price: 250000, days: 60 },
    { id: 'ptk_20', gymId: GYM, name: '20 sessions', sessions: 20, price: 450000, days: 120 },
    { id: 'ptk_1', gymId: GYM, name: 'Single session', sessions: 1, price: 30000, days: null },
  ];
  db.payments.push({ id: 'p_pt1', gymId: GYM, memberId: 'u_thiri', amount: 250000, method: 'kbzpay', ptSessions: 10, paidAt: iso(-20), transactionNo: '01003984021770' });
  db.ptPacks = [{
    id: 'pt_thiri', gymId: GYM, memberId: 'u_thiri', name: '10 sessions', coach: 'Ko Zaw', sessions: 10, used: 3, price: 250000,
    endsOn: todayKey(addDays(now, 39)), paymentId: 'p_pt1', createdAt: iso(-20),
  }];
  db.ptSessions = [18, 11, 4].map((daysAgo, i) => ({
    id: `pts_thiri_${i}`, gymId: GYM, packId: 'pt_thiri', memberId: 'u_thiri', coach: 'Ko Zaw', at: visitAt(daysAgo, 0),
  }));

  // Demo only (not in seed.sql, so the database tests keep exact numbers): three weeks of booked
  // classes marked came or missed, for the owner's report and a member's class record. Ko Htet often misses.
  const PAST_CLASS_PEOPLE = ['u_thiri', 'u_htet', 'u_naylin', 'u_sumyat', 'u_paing'];
  // Demo only: two membership types besides the standard prices.
  db.membershipTypes = [
    {
      id: 'mt_student', gymId: GYM, name: 'Student', note: 'With a student card', active: true, createdAt: iso(-60),
      prices: [{ months: 1, price: 35000 }, { months: 3, price: 95000 }],
    },
    {
      id: 'mt_morning', gymId: GYM, name: 'Morning only', note: 'Before 12 noon', active: true, createdAt: iso(-50),
      prices: [{ months: 1, price: 40000 }, { months: 3, price: 110000 }],
    },
  ];
  // Demo only: Nay Lin came with Ma Thiri's invite; his first payment gave her 7 free days.
  db.referralRewards = [
    { id: 'rr_naylin', gymId: GYM, referrerId: 'u_thiri', friendId: 'u_naylin', days: 7, paymentId: 'p4', createdAt: iso(-10) },
  ];
  // Demo only: Ma Hnin closed the cash drawer the last two evenings: 2,000 Ks short, then matched.
  const evening = (daysAgo: number, hour = 21) => {
    const d = addDays(now, -daysAgo);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  // Lockers 1-20 at the gym's (first) branch: Ma Thiri has 3, Ko Htet has 7 (ending soon).
  const branch = `br_${GYM}`;
  db.lockers = Array.from({ length: 20 }, (_, i) => ({
    id: `lk${i + 1}`, gymId: GYM, branchId: branch, number: String(i + 1), active: true, createdAt: iso(-90),
  }));
  const rental = (id: string, lockerId: string, memberId: string, paymentId: string, daysAgo: number, months: number) => {
    const from = todayKey(addDays(now, -daysAgo));
    return {
      id, gymId: GYM, lockerId, memberId, paymentId, fromDate: from, until: rentalUntil(from, months), endedAt: null,
      rentedBy: 'u_hnin', createdAt: iso(-daysAgo),
    };
  };
  db.lockerRentals = [rental('lr1', 'lk3', 'u_thiri', 'pl1', 40, 3), rental('lr2', 'lk7', 'u_htet', 'pl2', 58, 2)];

  // Nay Lin pays for himself and Thura: a family of two.
  db.families = [{ id: 'fa1', gymId: GYM, name: "Nay Lin's family", payerId: 'u_naylin', createdAt: iso(-3) }];
  for (const u of db.users) if (u.id === 'u_naylin' || u.id === 'u_thura') u.familyId = 'fa1';

  // Machines: Treadmill 2 out of order since yesterday, the rowing machine due its service in a few days.
  const machine = (id: string, name: string, area: string, serviceMonths: number | null, lastServiceDaysAgo?: number) => ({
    id, gymId: GYM, branchId: branch, name, area, serviceMonths,
    lastService: lastServiceDaysAgo == null ? null : todayKey(addDays(now, -lastServiceDaysAgo)),
    brokenAt: null as string | null, brokenNote: null as string | null, brokenBy: null as string | null, fixedAt: null, active: true, createdAt: iso(-120),
  });
  db.equipment = [
    machine('eq1', 'Treadmill 1', 'Cardio', 3, 30), { ...machine('eq2', 'Treadmill 2', 'Cardio', 3, 30),
      brokenAt: iso(-1), brokenNote: 'Belt slips at high speed', brokenBy: 'u_hnin' },
    machine('eq3', 'Rowing machine', 'Cardio', 6, 178), machine('eq4', 'Leg press', 'Weights', null),
    machine('eq5', 'Cable crossover', 'Weights', 12, 100), machine('eq6', 'Smith machine', 'Weights', null),
  ];

  db.cashCloses = [
    {
      id: 'cc_1', gymId: GYM, branchId: `br_${GYM}`, closedBy: 'u_hnin', openedAt: evening(2, 6), closedAt: evening(2), opening: 0,
      cashIn: 95000, payments: 2, shopIn: 0, sales: 0, paidOut: 0, expected: 95000, counted: 93000, difference: -2000, taken: 80000, note: '',
    },
    {
      id: 'cc_2', gymId: GYM, branchId: `br_${GYM}`, closedBy: 'u_hnin', openedAt: evening(2), closedAt: evening(1), opening: 13000,
      cashIn: 50000, payments: 1, shopIn: 0, sales: 0, paidOut: 0, expected: 63000, counted: 63000, difference: 0, taken: 50000,
      note: 'The receipt printer needs new paper.',
    },
  ];
  // Who did what: a week at the desk, with three things for the owner to check.
  const desk = { actorId: 'u_hnin', actorName: 'Ma Hnin', actorRole: 'staff' as const, gymId: GYM, branchId: `br_${GYM}` };
  const boss = { actorId: 'u_owner', actorName: 'Ko Zaw', actorRole: 'owner' as const, gymId: GYM, branchId: `br_${GYM}` };
  const at = (daysAgo: number, hour: number, minute = 0) => {
    const d = addDays(now, -daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  db.activity = [
    { ...boss, id: 'ac_1', kind: 'payment', memberId: 'u_thiri', memberName: 'Ma Thiri', amount: 135000,
      detail: { months: 3, method: 'kbzpay' }, flagged: false, at: at(6, 10, 15) },
    { ...desk, id: 'ac_2', kind: 'guestIn', memberId: 'u_htet', memberName: 'Ko Htet', amount: null,
      detail: { guest: 'Thant Zin', phone: '09 777 900 200' }, flagged: false, at: at(7, 18, 40) },
    { ...desk, id: 'ac_3', kind: 'payment', memberId: 'u_htet', memberName: 'Ko Htet', amount: 40000,
      detail: { months: 1, method: 'cash', price: 50000 }, flagged: true, at: at(3, 9, 5) },
    { ...desk, id: 'ac_4', kind: 'pause', memberId: 'u_eimon', memberName: 'Ei Mon', amount: null,
      detail: { days: 14, reason: 'Visiting family in Mandalay' }, flagged: false, at: at(3, 17, 30) },
    { ...desk, id: 'ac_5', kind: 'cashClose', memberId: null, memberName: '', amount: 93000,
      detail: { expected: 95000, difference: -2000, taken: 80000, closeId: 'cc_1' }, flagged: true, at: evening(2) },
    { ...desk, id: 'ac_6', kind: 'saleUndone', memberId: null, memberName: '', amount: 3500,
      detail: { method: 'cash' }, flagged: true, at: at(1, 19, 20) },
    { ...desk, id: 'ac_7', kind: 'cashClose', memberId: null, memberName: '', amount: 63000,
      detail: { expected: 63000, taken: 50000, closeId: 'cc_2' }, flagged: false, at: evening(1) },
  ];
  // Demo only: Ma Hnin's salary and morning shift, and her shifts of the last two weeks (two late starts).
  db.staffPay = [{ staffId: 'u_hnin', salary: 250000, shiftStart: '06:00' }];
  const shiftAt = (daysAgo: number, hour: number, minute: number) => {
    const d = addDays(now, -daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  db.staffShifts = [];
  for (let daysAgo = 1; daysAgo <= 14; daysAgo++) {
    if (daysAgo % 7 === 0) continue; // her day off
    const late = daysAgo === 3 ? 12 : daysAgo === 9 ? 25 : 0;
    db.staffShifts.push({
      id: `sh_${daysAgo}`, gymId: GYM, staffId: 'u_hnin', branchId: `br_${GYM}`,
      clockIn: shiftAt(daysAgo, 6, late), clockOut: shiftAt(daysAgo, 14, 5), lateMinutes: late, forgot: false,
    });
  }
  db.salaryPayments = [];
  // Demo only: what the front desk sells. The energy drink is already running low.
  db.products = ([
    ['pr_water', 'Water 1 L', 500, 40, 10], ['pr_energy', 'Energy drink', 1500, 4, 5],
    ['pr_shake', 'Protein shake', 3000, 15, 5], ['pr_towel', 'Towel hire', 1000, null, 5],
  ] as const).map(([pid, name, price, stock, lowAt], i) => ({
    id: pid, gymId: GYM, name, price, stock, lowAt, active: true, createdAt: iso(-60 + i),
  }));
  db.sales = [];
  // Demo only: day passes for walk-ins, paid by wallet (so the cash drawer stays as it is). Nay Lin came on a
  // day pass before he joined; Min Thu is on a 10-visit pass and came three times.
  db.dayPasses = [];
  db.dayPassVisits = [];
  const passAt = (daysAgo: number) => {
    const d = addDays(now, -daysAgo);
    d.setHours(17, 30, 0, 0);
    return d.toISOString();
  };
  ([
    ['dp_naylin', 'Day pass', 1, 1, 5000, 'Nay Lin', '09 455 999 000', 14, [14], 'kbzpay'],
    ['dp_minthu', '10 visits', 10, 60, 40000, 'Min Thu', '09 788 123 456', 6, [6, 4, 2], 'wavepay'],
    ['dp_aung', 'Day pass', 1, 1, 5000, 'Aung Aung', '', 1, [1], 'kbzpay'],
  ] as const).forEach(([pid, pass, visits, days, price, name, phone, ago, came, method]) => {
    const saleId = `sa_${pid}`;
    db.sales!.push({
      id: saleId, gymId: GYM, branchId: `br_${GYM}`, soldBy: 'u_hnin', method, total: price, soldAt: passAt(ago),
      items: [{ productId: null, name: pass, price, qty: 1 }],
    });
    db.dayPasses!.push({
      id: pid, gymId: GYM, branchId: `br_${GYM}`, saleId, soldBy: 'u_hnin', pass, visits, price, name, phone,
      lastDay: todayKey(addDays(now, -ago + days - 1)), used: came.length, createdAt: passAt(ago), lastVisitAt: passAt(came.at(-1)!),
    });
    came.forEach((d) => db.dayPassVisits!.push({ id: `dv_${pid}_${d}`, passId: pid, gymId: GYM, branchId: `br_${GYM}`, at: passAt(d), byId: 'u_hnin' }));
  });
  db.classBookings = [];
  for (let daysAgo = 1; daysAgo <= 21; daysAgo++) {
    const date = todayKey(addDays(now, -daysAgo));
    const weekday = ((addDays(now, -daysAgo).getDay() + 6) % 7) + 1;
    for (const c of db.classes!.filter((x) => x.spots && x.weekday === weekday)) {
      PAST_CLASS_PEOPLE.forEach((memberId, k) => {
        if ((daysAgo + k) % 3 === 0) return;
        const attended = memberId === 'u_htet' ? daysAgo % 2 === 0 : (daysAgo * 7 + k) % 9 !== 0;
        db.classBookings!.push({
          id: `bk_${c.id}_${date}_${memberId}`, gymId: GYM, classId: c.id, date, memberId, waiting: false,
          createdAt: addDays(now, -daysAgo - 1).toISOString(), attended,
        });
      });
    }
  }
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
  return db;
}
