/**
 * The words of each push notification, in English and Burmese. The database queues a kind and its
 * details (supabase/migrations/20270107000000_push_notifications.sql); this turns them into a title
 * and a line, in the language of the phone it goes to. Have a native speaker check the Burmese.
 *
 * Phone apps follow Google Play's rules: nothing here mentions paying for the Gymo plan. (What a member
 * owes their own gym for their membership is the gym's business, shown in Ks in the app as well.)
 */
export type Lang = 'en' | 'my';

export interface Queued {
  kind: string;
  data: Record<string, unknown>;
  lang: string;
}

export interface Message {
  title: string;
  body: string;
  /** The screen a tap opens. */
  path: string;
}

const MY_MONTHS = ['ဇန်နဝါရီ', 'ဖေဖော်ဝါရီ', 'မတ်', 'ဧပြီ', 'မေ', 'ဇွန်', 'ဇူလိုင်', 'ဩဂုတ်', 'စက်တင်ဘာ', 'အောက်တိုဘာ', 'နိုဝင်ဘာ', 'ဒီဇင်ဘာ'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A day as the app writes it: "12 Jan 2027" / "12 ဇန်နဝါရီ 2027". `day` is YYYY-MM-DD. */
export function formatDay(day: unknown, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) return '';
  const months = lang === 'my' ? MY_MONTHS : EN_MONTHS;
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

/** A time as the app writes it: "6:00 PM" / "ညနေ 6:00". `time` is HH:MM. */
export function formatTime(time: unknown, lang: Lang): string {
  const m = /^(\d{2}):(\d{2})/.exec(String(time));
  if (!m) return '';
  const h = Number(m[1]);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang === 'en') return `${h12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
  const period = h < 12 ? 'မနက်' : h < 16 ? 'နေ့လယ်' : h < 19 ? 'ညနေ' : 'ည';
  return `${period} ${h12}:${m[2]}`;
}

const text = (v: unknown, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
/** An amount as people write it: "20,000 Ks" / "20,000 ကျပ်". */
const ks = (v: unknown, lang: Lang) => `${count(v).toLocaleString('en-US')} ${lang === 'my' ? 'ကျပ်' : 'Ks'}`;

type Words = (d: Record<string, unknown>, lang: Lang) => { title: string; body: string } | null;

// Closed days: "on 12 Apr 2027" or "from 13 Apr 2027 to 16 Apr 2027", and why (the owner's words, else the kind).
const EN_KINDS: Record<string, string> = { holiday: 'a holiday', power: 'a power cut', repairs: 'repairs' };
const MY_KINDS_TEXT: Record<string, string> = { holiday: 'ပိတ်ရက်', power: 'မီးပြတ်', repairs: 'ပြုပြင်' };
const closedDays = (d: Record<string, unknown>, l: Lang) => d.starts === d.ends
  ? (l === 'my' ? formatDay(d.starts, l) : `on ${formatDay(d.starts, l)}`)
  : (l === 'my' ? `${formatDay(d.starts, l)} မှ ${formatDay(d.ends, l)} အထိ` : `from ${formatDay(d.starts, l)} to ${formatDay(d.ends, l)}`);
const closedWhy = (d: Record<string, unknown>, kinds: Record<string, string>) => {
  const why = text(d.reason, 80) || kinds[String(d.kind)] || '';
  return why ? (kinds === EN_KINDS ? ` for ${why}` : ` (${why})`) : '';
};

// What the front desk did that the owner should check (supabase/migrations/20270206000000_activity_log.sql).
const EN_CHECK: Record<string, string> = {
  lowPrice: 'sold a membership for less than its price', saleUndone: 'undid a shop sale', ptUndone: 'took back a training session',
  memberEdited: 'changed a member’s phone number', expenseChanged: 'changed an expense', expenseDeleted: 'deleted an expense',
};
const MY_CHECK: Record<string, string> = {
  lowPrice: 'အသင်းဝင်ကြေးကို ဈေးနှုန်းထက် လျှော့ရောင်းခဲ့သည်', saleUndone: 'ဆိုင်အရောင်းတစ်ခုကို ပြန်ဖျက်ခဲ့သည်',
  ptUndone: 'လေ့ကျင့်ပေးမှု တစ်ကြိမ်ကို ပြန်ယူခဲ့သည်', memberEdited: 'အသင်းဝင်တစ်ဦး၏ ဖုန်းနံပါတ်ကို ပြောင်းခဲ့သည်',
  expenseChanged: 'အသုံးစရိတ်တစ်ခုကို ပြင်ခဲ့သည်', expenseDeleted: 'အသုံးစရိတ်တစ်ခုကို ဖျက်ခဲ့သည်',
};

const en: Record<string, Words> = {
  announcement: (d) => ({ title: 'New announcement', body: text(d.title) }),
  comment: (d) => ({ title: 'New comment', body: `${text(d.name, 80)} commented on your post.` }),
  renewed: (d, l) => ({
    title: 'Membership renewed',
    body: `Your membership now runs until ${formatDay(d.date, l)}.${count(d.owed) > 0 ? ` You still owe ${ks(d.owed, l)}.` : ''}`,
  }),
  celebration: (d) => {
    const days = count(d.days);
    const gift = days > 0 ? ` ${days === 1 ? '1 free day was' : `${days} free days were`} added to your membership as a gift.` : '';
    if (d.kind === 'visits') return { title: `${count(d.value)} visits!`, body: `You have come to ${text(d.gym, 80)} ${count(d.value)} times. Well done, keep it up!` };
    if (d.kind === 'anniversary') {
      return { title: count(d.value) === 1 ? '1 year with us' : `${count(d.value)} years with us`, body: `Thank you for training at ${text(d.gym, 80)}!` };
    }
    return { title: 'Happy birthday!', body: `Everyone at ${text(d.gym, 80)} wishes you a happy birthday.${gift}` };
  },
  owedPaid: (d, l) => ({
    title: 'Payment received',
    body: count(d.left) > 0 ? `${ks(d.amount, l)} received. You still owe ${ks(d.left, l)}.` : `${ks(d.amount, l)} received. You owe nothing now. Thank you!`,
  }),
  memberJoined: (d) => ({ title: 'New member', body: `${text(d.name, 80)} joined your gym on Gymo.` }),
  endsSoon: (d, l) => ({
    title: 'Membership ends soon',
    body: `Your membership ends on ${formatDay(d.date, l)}, in 3 days. Renew at the front desk to keep training.`,
  }),
  endsToday: () => ({ title: 'Last day today', body: 'Today is the last day of your membership.' }),
  ended: () => ({ title: 'Membership ended', body: 'Your membership ended yesterday. Renew at the front desk to train again.' }),
  deskSummary: (d) => {
    const ending = count(d.ending);
    const ended = count(d.ended);
    const parts = [
      ending && (ending === 1 ? '1 membership ends this week' : `${ending} memberships end this week`),
      ended && (ended === 1 ? '1 ended yesterday' : `${ended} ended yesterday`),
    ].filter(Boolean);
    return parts.length ? { title: 'Renewals', body: `${parts.join(', ')}.` } : null;
  },
  planEnds: (d, l) => ({ title: 'Gymo plan', body: `Your gym's Gymo plan ends on ${formatDay(d.date, l)}.` }),
  planLocks: () => ({ title: 'Gymo plan', body: 'Your gym becomes read-only tomorrow. Nothing will be lost.' }),
  classSpot: (d, l) => ({
    title: 'You got a spot',
    body: `A spot opened in ${text(d.name, 60)} on ${formatDay(d.date, l)} at ${formatTime(d.time, l)}. You're booked.`,
  }),
  classSoon: (d, l) => ({
    title: 'Class soon',
    body: `${text(d.name, 60)} starts at ${formatTime(d.time, l)}. See you there!`,
  }),
  ptSession: (d) => {
    const coach = text(d.coach, 60);
    const left = count(d.left);
    const done = coach ? `Your session with ${coach} is ticked off.` : 'Your training session is ticked off.';
    return {
      title: 'Training session done',
      body: left === 0 ? `${done} That was the last one in your pack.` : `${done} ${left === 1 ? '1 session' : `${left} sessions`} left.`,
    };
  },
  renewalRequest: (d) => {
    const months = count(d.months);
    return {
      title: 'Renewal to confirm',
      body: `${text(d.name, 80)} sent a renewal for ${months === 1 ? '1 month' : `${months} months`}. Check the screenshot and confirm it.`,
    };
  },
  renewalRejected: (d) => ({
    title: 'Renewal not confirmed',
    body: text(d.reason) ? `The front desk couldn't confirm your renewal: ${text(d.reason)}` : 'The front desk couldn\'t confirm your renewal.',
  }),  cashShort: (d) => ({
    title: 'Cash drawer short',
    body: `${text(d.name, 80)} closed the cash${text(d.branch, 80) ? ` at ${text(d.branch, 80)}` : ''} and the count was less than expected. Open to see.`,
  }),
  cashOver: (d) => ({
    title: 'Cash drawer over',
    body: `${text(d.name, 80)} closed the cash${text(d.branch, 80) ? ` at ${text(d.branch, 80)}` : ''} and the count was more than expected. Open to see.`,
  }),
  lowStock: (d) => ({
    title: count(d.left) === 0 ? 'Sold out' : 'Running low',
    body: count(d.left) === 0 ? `${text(d.name, 60)} is sold out in the shop.` : `${text(d.name, 60)}: ${count(d.left)} left in the shop.`,
  }),
  referralReward: (d) => ({
    title: 'Free days for you',
    body: `${text(d.name, 60)} joined the gym with your invite. ${count(d.days) === 1 ? '1 free day was' : `${count(d.days)} free days were`} added to your membership.`,
  }),
  // A message from the Gymo team (the admin app): their own words, in the language they wrote.
  gymoMessage: (d) => ({ title: text(d.title) || 'Gymo', body: text(d.body, 200) || text(d.title) }),
  gymClosed: (d, l) => ({
    title: 'Gym closed',
    body: `The gym is closed ${closedDays(d, l)}${closedWhy(d, EN_KINDS)}.${d.extend ? ' These days will be added to your membership.' : ''}`,
  }),
  closureDays: (d, l) => ({
    title: 'Days added',
    body: `The gym was closed, so ${count(d.days) === 1 ? '1 day was' : `${count(d.days)} days were`} added. Your membership now runs until ${formatDay(d.date, l)}.`,
  }),
  leadsDue: (d) => ({
    title: 'Follow up today',
    body: count(d.count) === 1 ? '1 person who asked about the gym is waiting for your call.' : `${count(d.count)} people who asked about the gym are waiting for your call.`,
  }),
  feedbackNew: (d) => ({
    title: d.kind === 'complaint' ? 'New complaint' : d.kind === 'praise' ? 'New praise' : 'New suggestion',
    body: `${text(d.name, 80) || 'A member (no name)'}${count(d.rating) > 0 ? ` gave ${count(d.rating)} ${count(d.rating) === 1 ? 'star' : 'stars'}` : ' wrote to you'}. Tap to read and reply.`,
  }),
  feedbackReply: () => ({ title: 'The gym replied', body: 'The owner answered your feedback. Tap to read it.' }),
  challengeNew: (d, l) => ({
    title: `New challenge: ${text(d.title, 60)}`,
    body: `Come ${count(d.goal)} ${count(d.goal) === 1 ? 'day' : 'days'} between ${formatDay(d.starts, l)} and ${formatDay(d.ends, l)} to earn the badge.`,
  }),
  badgeEarned: (d) => ({ title: 'Badge earned!', body: `You finished "${text(d.title, 60)}". Well done!` }),
  missYou: (d) => ({
    title: 'We miss you!',
    body: `${text(d.gym, 80) || 'Your gym'} has not seen you for a while. Your membership is still running: come and train this week!`,
  }),
  deskCheck: (d) => ({
    title: 'Check this',
    body: `${text(d.name, 80)} ${EN_CHECK[text(d.what)] ?? 'did something to check'}. Open to see.`,
  }),
  guestCame: (d) => ({ title: 'Your friend came', body: `${text(d.name, 60)} came to the gym with your guest pass.` }),
  sharedPhone: (d) => ({
    title: 'Another phone',
    body: `${text(d.name, 80)} checked in from a different phone than usual. Check it is really them.`,
  }),
};

const my: Record<string, Words> = {
  announcement: (d) => ({ title: 'ကြေညာချက် အသစ်', body: text(d.title) }),
  comment: (d) => ({ title: 'မှတ်ချက် အသစ်', body: `${text(d.name, 80)} က သင့်ပို့စ်တွင် မှတ်ချက်ပေးခဲ့သည်။` }),
  renewed: (d, l) => ({
    title: 'သက်တမ်းတိုးပြီးပါပြီ',
    body: `သင့်အသင်းဝင်ခြင်း ${formatDay(d.date, l)} အထိ ရှိပါသည်။${count(d.owed) > 0 ? ` ${ks(d.owed, l)} ပေးရန် ကျန်ပါသေးသည်။` : ''}`,
  }),
  celebration: (d) => {
    const gift = count(d.days) > 0 ? ` လက်ဆောင်အဖြစ် သင့်အသင်းဝင်ခြင်းတွင် အခမဲ့ ${count(d.days)} ရက် ထည့်ပေးပြီးပါပြီ။` : '';
    if (d.kind === 'visits') return { title: `${count(d.value)} ကြိမ် ပြည့်ပါပြီ!`, body: `${text(d.gym, 80)} သို့ ${count(d.value)} ကြိမ် လာရောက်ခဲ့ပြီ။ ဆက်ကြိုးစားပါ။` };
    if (d.kind === 'anniversary') return { title: `${count(d.value)} နှစ် ပြည့်ပါပြီ`, body: `${text(d.gym, 80)} တွင် လေ့ကျင့်သည့်အတွက် ကျေးဇူးတင်ပါသည်။` };
    return { title: 'မွေးနေ့ မင်္ဂလာပါ!', body: `${text(d.gym, 80)} မှ အားလုံး မွေးနေ့ ဆုတောင်းပါသည်။${gift}` };
  },
  owedPaid: (d, l) => ({
    title: 'ငွေ လက်ခံရရှိပါပြီ',
    body: count(d.left) > 0 ? `${ks(d.amount, l)} လက်ခံရရှိပါပြီ။ ${ks(d.left, l)} ပေးရန် ကျန်ပါသေးသည်။` : `${ks(d.amount, l)} လက်ခံရရှိပါပြီ။ ပေးရန် ကျန်ငွေ မရှိတော့ပါ။ ကျေးဇူးတင်ပါသည်။`,
  }),
  memberJoined: (d) => ({ title: 'အသင်းဝင် အသစ်', body: `${text(d.name, 80)} သည် Gymo တွင် သင့်ဂျင်သို့ ဝင်လာပါပြီ။` }),
  endsSoon: (d, l) => ({
    title: 'အသင်းဝင်ခြင်း မကြာမီ ကုန်မည်',
    body: `သင့်အသင်းဝင်ခြင်း ${formatDay(d.date, l)} တွင် ကုန်ပါမည် (၃ ရက်)။ ဆက်လေ့ကျင့်ရန် ကောင်တာတွင် သက်တမ်းတိုးပါ။`,
  }),
  endsToday: () => ({ title: 'ယနေ့ နောက်ဆုံးရက်', body: 'ယနေ့သည် သင့်အသင်းဝင်ခြင်း၏ နောက်ဆုံးရက် ဖြစ်ပါသည်။' }),
  ended: () => ({ title: 'အသင်းဝင်ခြင်း ကုန်သွားပါပြီ', body: 'သင့်အသင်းဝင်ခြင်း မနေ့က ကုန်သွားပါပြီ။ ပြန်လေ့ကျင့်ရန် ကောင်တာတွင် သက်တမ်းတိုးပါ။' }),
  deskSummary: (d) => {
    const ending = count(d.ending);
    const ended = count(d.ended);
    const parts = [
      ending && `ဤအပတ် သက်တမ်းကုန်မည့်သူ ${ending} ဦး`,
      ended && `မနေ့က ကုန်သွားသူ ${ended} ဦး`,
    ].filter(Boolean);
    return parts.length ? { title: 'သက်တမ်းတိုးရန်', body: `${parts.join('၊ ')}။` } : null;
  },
  planEnds: (d, l) => ({ title: 'Gymo အစီအစဉ်', body: `သင့်ဂျင်၏ Gymo အစီအစဉ် ${formatDay(d.date, l)} တွင် ကုန်ပါမည်။` }),
  planLocks: () => ({ title: 'Gymo အစီအစဉ်', body: 'သင့်ဂျင်သည် မနက်ဖြန်မှစ၍ ကြည့်ရုံသာ ဖြစ်ပါမည်။ ဘာမှ မပျောက်ပါ။' }),
  classSpot: (d, l) => ({
    title: 'နေရာ ရပါပြီ',
    body: `${formatDay(d.date, l)} ${formatTime(d.time, l)} ${text(d.name, 60)} အတန်းတွင် နေရာလွတ်သွားသဖြင့် သင့်အတွက် ဘွတ်ကင် လုပ်ပြီးပါပြီ။`,
  }),
  classSoon: (d, l) => ({
    title: 'အတန်း မကြာမီ စမည်',
    body: `${text(d.name, 60)} အတန်းသည် ${formatTime(d.time, l)} တွင် စပါမည်။ စောင့်နေပါမည်။`,
  }),
  ptSession: (d) => {
    const coach = text(d.coach, 60);
    const done = coach ? `${coach} နှင့် လေ့ကျင့်မှု တစ်ကြိမ် မှတ်ပြီးပါပြီ။` : 'လေ့ကျင့်မှု တစ်ကြိမ် မှတ်ပြီးပါပြီ။';
    return {
      title: 'လေ့ကျင့်မှု ပြီးပါပြီ',
      body: count(d.left) === 0 ? `${done} သင့် package ၏ နောက်ဆုံးအကြိမ် ဖြစ်ပါသည်။` : `${done} ${count(d.left)} ကြိမ် ကျန်ပါသည်။`,
    };
  },
  renewalRequest: (d) => ({
    title: 'အတည်ပြုရန် သက်တမ်းတိုးမှု',
    body: `${text(d.name, 80)} က ${count(d.months)} လ သက်တမ်းတိုးရန် ပို့ထားပါသည်။ Screenshot ကို စစ်ပြီး အတည်ပြုပါ။`,
  }),
  renewalRejected: (d) => ({
    title: 'သက်တမ်းတိုးမှု အတည်မပြုနိုင်ပါ',
    body: text(d.reason) ? `ကောင်တာမှ သင့်သက်တမ်းတိုးမှုကို အတည်မပြုနိုင်ပါ- ${text(d.reason)}` : 'ကောင်တာမှ သင့်သက်တမ်းတိုးမှုကို အတည်မပြုနိုင်ပါ။',
  }),  cashShort: (d) => ({
    title: 'ငွေအိတ် လိုနေသည်',
    body: `${text(d.name, 80)} က${text(d.branch, 80) ? ` ${text(d.branch, 80)} တွင်` : ''} ငွေစာရင်း ပိတ်ရာ ရေတွက်ငွေ ရှိသင့်သည်ထက် နည်းနေပါသည်။ ဖွင့်ကြည့်ပါ။`,
  }),
  cashOver: (d) => ({
    title: 'ငွေအိတ် ပိုနေသည်',
    body: `${text(d.name, 80)} က${text(d.branch, 80) ? ` ${text(d.branch, 80)} တွင်` : ''} ငွေစာရင်း ပိတ်ရာ ရေတွက်ငွေ ရှိသင့်သည်ထက် များနေပါသည်။ ဖွင့်ကြည့်ပါ။`,
  }),
  lowStock: (d) => ({
    title: count(d.left) === 0 ? 'ကုန်သွားပါပြီ' : 'နည်းနေပါပြီ',
    body: count(d.left) === 0 ? `ဆိုင်တွင် ${text(d.name, 60)} ကုန်သွားပါပြီ။` : `ဆိုင်တွင် ${text(d.name, 60)} ${count(d.left)} ခုသာ ကျန်ပါသည်။`,
  }),
  referralReward: (d) => ({
    title: 'အခမဲ့ ရက်များ ရပါပြီ',
    body: `${text(d.name, 60)} သည် သင့်ဖိတ်ခေါ်မှုဖြင့် ဂျင်သို့ ဝင်လာပါပြီ။ သင့်အသင်းဝင်ခြင်းတွင် အခမဲ့ ${count(d.days)} ရက် ထည့်ပေးပြီးပါပြီ။`,
  }),
  gymoMessage: (d) => ({ title: text(d.title) || 'Gymo', body: text(d.body, 200) || text(d.title) }),
  gymClosed: (d, l) => ({
    title: 'ဂျင် ပိတ်ပါမည်',
    body: `ဂျင်သည် ${closedDays(d, l)} ပိတ်ပါမည်${closedWhy(d, MY_KINDS_TEXT)}။${d.extend ? ' ဤရက်များကို သင့်အသင်းဝင်ခြင်းတွင် ထည့်ပေးပါမည်။' : ''}`,
  }),
  closureDays: (d, l) => ({
    title: 'ရက်များ ထည့်ပေးပြီး',
    body: `ဂျင်ပိတ်ခဲ့သဖြင့် ${count(d.days)} ရက် ထည့်ပေးပြီးပါပြီ။ သင့်အသင်းဝင်ခြင်း ${formatDay(d.date, l)} အထိ ဖြစ်ပါသည်။`,
  }),
  leadsDue: (d) => ({
    title: 'ယနေ့ ဆက်သွယ်ရန်',
    body: `ဂျင်အကြောင်း မေးမြန်းခဲ့သူ ${count(d.count)} ဦး သင့်ဖုန်းကို စောင့်နေပါသည်။`,
  }),
  feedbackNew: (d) => ({
    title: d.kind === 'complaint' ? 'တိုင်ကြားချက် အသစ်' : d.kind === 'praise' ? 'ချီးကျူးချက် အသစ်' : 'အကြံပြုချက် အသစ်',
    body: `${text(d.name, 80) || 'အမည်မဖော်သော အသင်းဝင်'}${count(d.rating) > 0 ? ` ကြယ် ${count(d.rating)} ပွင့် ပေးခဲ့သည်` : ' စာရေးခဲ့သည်'}။ ဖတ်ပြီး ပြန်ဖြေရန် နှိပ်ပါ။`,
  }),
  feedbackReply: () => ({ title: 'ဂျင်မှ ပြန်ဖြေပြီး', body: 'ပိုင်ရှင်က သင့်အကြံပြုချက်ကို ပြန်ဖြေထားပါသည်။ ဖတ်ရန် နှိပ်ပါ။' }),
  challengeNew: (d, l) => ({
    title: `စိန်ခေါ်မှု အသစ် - ${text(d.title, 60)}`,
    body: `တံဆိပ်ရရန် ${formatDay(d.starts, l)} မှ ${formatDay(d.ends, l)} အတွင်း ${count(d.goal)} ရက် လာပါ။`,
  }),
  badgeEarned: (d) => ({ title: 'တံဆိပ် ရပြီ!', body: `"${text(d.title, 60)}" ကို ပြီးမြောက်ပါပြီ။ ကောင်းလိုက်တာ!` }),
  missYou: (d) => ({
    title: 'သင့်ကို လွမ်းနေပါပြီ!',
    body: `${text(d.gym, 80) || 'သင့်ဂျင်'} တွင် သင့်ကို မတွေ့ရတာ ကြာပါပြီ။ အသင်းဝင် သက်တမ်း ရှိနေဆဲဖြစ်၍ ဤအပတ် လာရောက် လေ့ကျင့်ပါ။`,
  }),
  deskCheck: (d) => ({
    title: 'စစ်ကြည့်ပါ',
    body: `${text(d.name, 80)} က ${MY_CHECK[text(d.what)] ?? 'စစ်ကြည့်သင့်သည့် အရာတစ်ခု လုပ်ခဲ့သည်'}။ ဖွင့်ကြည့်ပါ။`,
  }),
  guestCame: (d) => ({ title: 'သင့်သူငယ်ချင်း ရောက်လာပြီ', body: `${text(d.name, 60)} သည် သင့် ဧည့်သည်လက်မှတ်ဖြင့် ဂျင်သို့ ရောက်လာပါပြီ။` }),
  sharedPhone: (d) => ({
    title: 'အခြားဖုန်း',
    body: `${text(d.name, 80)} သည် အမြဲသုံးသော ဖုန်းမဟုတ်သည့် ဖုန်းဖြင့် ဝင်ရောက်ခဲ့သည်။ သူကိုယ်တိုင် ဟုတ်မဟုတ် စစ်ကြည့်ပါ။`,
  }),
};

/** The notification for a queued row, or null for a kind this version doesn't know or has nothing to say. */
export function buildMessage(row: Queued): Message | null {
  const lang: Lang = row.lang === 'my' ? 'my' : 'en';
  const words = (lang === 'my' ? my : en)[row.kind];
  const made = words?.(row.data ?? {}, lang);
  if (!made || !made.body) return null;
  const path = typeof row.data?.path === 'string' && row.data.path.startsWith('/') ? row.data.path : '/';
  return { ...made, path };
}

/** Every kind has words in both languages (checked by the tests). */
export const KINDS = Object.keys(en);
export const MY_KINDS = Object.keys(my);
