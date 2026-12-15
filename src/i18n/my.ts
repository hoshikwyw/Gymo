import type { Translation } from './en';

// Burmese (Unicode). Please have a native speaker review the wording before launch.
const my: Translation = {
  app: { slogan: 'အတူကျင့်၊ အတူတိုးတက်' },
  common: {
    save: 'သိမ်းမည်', cancel: 'မလုပ်တော့ပါ', delete: 'ဖျက်မည်', add: 'ထည့်မည်', edit: 'ပြင်မည်', close: 'ပိတ်မည်',
    search: 'ရှာရန်', call: 'ဖုန်းခေါ်', viber: 'Viber', done: 'ပြီးပြီ', today: 'ယနေ့', kg: 'ကီလို', cm: 'စင်တီ',
    kcal: 'ကယ်လိုရီ', optional: 'မဖြစ်မနေမဟုတ်', confirmDelete: 'ဖျက်မှာ သေချာပါသလား။ ပြန်ယူလို့ မရပါ။',
    yes: 'ဟုတ်ကဲ့', no: 'မဟုတ်ပါ', none: 'မရှိ', days: '{{count}} ရက်', language: 'ဘာသာစကား', logout: 'ထွက်မည်',
  },
  auth: {
    welcome: 'Gymo မှ ကြိုဆိုပါတယ်',
    demoTitle: 'နမူနာ အကောင့်များ',
    demoHint: 'စမ်းသုံးရန် အကောင့်တစ်ခု ရွေးပါ။ Backend ချိတ်ပြီးမှ တကယ့် login ရပါမည်။',
    owner: 'ဂျင်ပိုင်ရှင်', member: 'အသင်းဝင်',
    joinTitle: 'သင့်ဂျင်ကို ဝင်ရောက်ပါ',
    joinHint: 'ဂျင်ကုဒ်ကို သင့်ဂျင်မှာ မေးပါ။',
    code: 'ဂျင်ကုဒ်', name: 'အမည်', phone: 'ဖုန်းနံပါတ်',
    join: 'ဂျင်ဝင်မည်', resetDemo: 'နမူနာဒေတာ ပြန်စမည်',
  },
  tabs: {
    dashboard: 'ပင်မ', members: 'အသင်းဝင်', workouts: 'လေ့ကျင့်ခန်း', more: 'နောက်ထပ်',
    today: 'ယနေ့', progress: 'တိုးတက်မှု', community: 'အသိုင်းအဝိုင်း', me: 'ကျွန်ုပ်',
  },
  status: { active: 'သက်တမ်းရှိ', expiring: 'ကုန်ခါနီး', expired: 'သက်တမ်းကုန်', none: 'မပေးရသေး' },
  dashboard: {
    activeMembers: 'သက်တမ်းရှိ အသင်းဝင်', checkInsToday: 'ယနေ့ ဝင်ရောက်သူ', expiringSoon: '၇ ရက်အတွင်း ကုန်မည်',
    incomeMonth: 'ယခုလ ဝင်ငွေ', expiringList: 'မကြာမီ သက်တမ်းတိုးရန်', noExpiring: 'ဒီအပတ် သက်တမ်းကုန်မည့်သူ မရှိပါ 🎉',
    recentCheckIns: 'ယနေ့ ဝင်ရောက်သူများ', noCheckIns: 'ယနေ့ ဝင်ရောက်သူ မရှိသေးပါ။',
    daysLeft: '{{count}} ရက် ကျန်', expiredAgo: '{{count}} ရက်က ကုန်ပြီ', endsToday: 'ယနေ့ ကုန်မည်',
  },
  members: {
    title: 'အသင်းဝင်များ', add: 'အသင်းဝင် ထည့်မည်', filterAll: 'အားလုံး', noMembers: 'အသင်းဝင် မတွေ့ပါ။',
    membership: 'အသင်းဝင်သက်တမ်း', endsOn: '{{date}} တွင် ကုန်မည်', renew: 'သက်တမ်းတိုးမည်', months: '{{count}} လ',
    month: '၁ လ', amount: 'ပမာဏ (ကျပ်)', method: 'ငွေပေးချေမှု', payments: 'ငွေပေးချေမှု မှတ်တမ်း', noPayments: 'ငွေပေးချေမှု မရှိသေးပါ။',
    plan: 'လေ့ကျင့်ခန်း အစီအစဉ်', assignPlan: 'အစီအစဉ် သတ်မှတ်မည်', noPlan: 'အစီအစဉ် မရှိ', remove: 'အသင်းဝင် ဖယ်ရှားမည်',
    goal: 'ပန်းတိုင်', joined: '{{date}} တွင် ဝင်ခဲ့', newEnd: 'သက်တမ်း အသစ် ကုန်ဆုံးရက်',
  },
  pay: { cash: 'ငွေသား', kbzpay: 'KBZPay', wavepay: 'WavePay', ayapay: 'AYA Pay' },
  workouts: {
    exercises: 'လေ့ကျင့်ခန်းများ', plans: 'အစီအစဉ်များ', addExercise: 'လေ့ကျင့်ခန်း ထည့်မည်', editExercise: 'လေ့ကျင့်ခန်း ပြင်မည်',
    name: 'အမည် (အင်္ဂလိပ်)', nameMy: 'အမည် (မြန်မာ)', muscle: 'ကြွက်သား အုပ်စု', video: 'ဗီဒီယို လင့်ခ်', notes: 'မှတ်ချက်',
    addPlan: 'အစီအစဉ်သစ်', editPlan: 'အစီအစဉ် ပြင်မည်', planName: 'အစီအစဉ် အမည်', level: 'အဆင့်', addDay: 'နေ့ ထည့်မည်',
    dayTitle: 'နေ့ အမည်', addItem: 'လေ့ကျင့်ခန်း ထည့်မည်', sets: 'ဆက်', reps: 'အကြိမ်', dayN: 'နေ့ {{n}}',
    daysCount: '{{count}} ရက်', membersOnPlan: 'အသင်းဝင် {{count}} ဦး', noExercises: 'လေ့ကျင့်ခန်း မရှိသေးပါ။',
    noPlans: 'အစီအစဉ် မရှိသေးပါ။', pickExercise: 'လေ့ကျင့်ခန်း ရွေးပါ', removeDay: 'နေ့ ဖယ်မည်',
  },
  muscle: {
    chest: 'ရင်ဘတ်', back: 'ကျော', legs: 'ခြေထောက်', shoulders: 'ပခုံး', arms: 'လက်မောင်း', core: 'ဗိုက်', cardio: 'ကာဒီယို',
    full: 'တစ်ကိုယ်လုံး',
  },
  level: { beginner: 'အစပြု', intermediate: 'အလယ်အလတ်', advanced: 'အဆင့်မြင့်' },
  more: {
    gym: 'ဂျင်', gymCode: 'ဝင်ရောက်ကုဒ်', gymCodeHint: 'အသင်းဝင်များ ဖုန်းမှ ဝင်နိုင်ရန် ဤကုဒ်ကို မျှဝေပါ။',
    pricing: 'အသင်းဝင်ကြေး', announcements: 'ကြေညာချက်များ', newAnnouncement: 'ကြေညာချက်သစ်',
    title: 'ခေါင်းစဉ်', body: 'စာ', noAnnouncements: 'ကြေညာချက် မရှိသေးပါ။', copyCode: 'ကုဒ် ကူးမည်',
    gymName: 'ဂျင်အမည်', address: 'လိပ်စာ', editGym: 'ဂျင်အချက်အလက် ပြင်မည်',
  },
  today: {
    hello: 'မင်္ဂလာပါ {{name}} 👋', membership: 'အသင်းဝင်သက်တမ်း', daysLeft: '{{count}} ရက် ကျန်', expired: 'သက်တမ်း ကုန်သွားပါပြီ',
    renewHint: 'ကောင်တာတွင် သက်တမ်းတိုးပါ။', checkIn: 'ဝင်ရောက်မည်', checkedIn: 'ယနေ့ ဝင်ရောက်ပြီး ✓',
    workout: 'ယနေ့ လေ့ကျင့်ခန်း', noPlan: 'နည်းပြက အစီအစဉ် မသတ်မှတ်ရသေးပါ။', finish: 'လေ့ကျင့်ခန်း ပြီးပြီ',
    progress: '{{total}} ခုအနက် {{done}} ခု ပြီး', announcements: 'ဂျင်မှ သတင်း', streak: '{{count}} ရက် ဆက်တိုက် 🔥',
  },
  progress: {
    body: 'ခန္ဓာကိုယ်', food: 'အစားအစာ', weight: 'ကိုယ်အလေးချိန်', waist: 'ခါးလုံး', logWeight: 'အလေးချိန် မှတ်မည်',
    goal: 'ကျွန်ုပ်၏ ပန်းတိုင်', goalText: 'သင့်ပန်းတိုင်က ဘာလဲ?', goalWeight: 'ပန်းတိုင် အလေးချိန် (ကီလို)',
    setGoal: 'ပန်းတိုင် သတ်မှတ်မည်', noLogs: 'အလေးချိန် မမှတ်ရသေးပါ။', change: 'စတင်ချိန်မှ {{value}} ကီလို',
    toGoal: 'ပန်းတိုင်ထိ {{value}} ကီလို', height: 'အရပ် (စင်တီ)', addFood: 'အစားအစာ ထည့်မည်', foodName: 'အစားအစာ',
    meal: 'နပ်', quickPick: 'မြန်မာ အစားအစာများ', totalToday: 'ယနေ့ {{kcal}} ကယ်လိုရီ', noFood: 'ယနေ့ ဘာမှ မမှတ်ရသေးပါ။',
    photo: 'ဓာတ်ပုံ', kcalApprox: 'ကယ်လိုရီများမှာ ခန့်မှန်းချက်သာ ဖြစ်ပါသည်။', bmi: 'BMI',
  },
  meal: { breakfast: 'မနက်စာ', lunch: 'နေ့လည်စာ', dinner: 'ညစာ', snack: 'သရေစာ' },
  community: {
    title: 'အသိုင်းအဝိုင်း', newPost: 'ပို့စ်အသစ်', whatsUp: 'အစားအစာ၊ တိုးတက်မှု သို့မဟုတ် ပန်းတိုင်ကို မျှဝေပါ…',
    post: 'တင်မည်', addPhoto: 'ဓာတ်ပုံ ထည့်မည်', comments: 'မှတ်ချက်များ', writeComment: 'မှတ်ချက် ရေးပါ…',
    noPosts: 'ပထမဆုံး ပို့စ်တင်သူ ဖြစ်လိုက်ပါ!', filterAll: 'အားလုံး',
  },
  kind: { food: '🍛 အစားအစာ', progress: '📈 တိုးတက်မှု', goal: '🎯 ပန်းတိုင်', general: '💬 အထွေထွေ' },
  me: { profile: 'ကိုယ်ရေး', name: 'အမည်', phone: 'ဖုန်း', gym: 'ကျွန်ုပ်၏ ဂျင်', workoutsDone: 'ပြီးခဲ့သော လေ့ကျင့်ခန်း' },
  toast: {
    working: 'လုပ်ဆောင်နေသည်…', saving: 'သိမ်းနေသည်…', saved: 'သိမ်းပြီးပါပြီ', error: 'တစ်ခုခု မှားသွားပါသည်။ ထပ်စမ်းကြည့်ပါ။',
    welcome: 'ကြိုဆိုပါတယ် {{name}}!', joined: '{{gym}} ကို ဝင်ရောက်ပြီးပါပြီ!', loggedOut: 'ထွက်ပြီးပါပြီ',
    memberAdded: 'အသင်းဝင် ထည့်ပြီးပါပြီ', memberRemoved: 'အသင်းဝင် ဖယ်ရှားပြီးပါပြီ', renewed: '{{date}} အထိ သက်တမ်းတိုးပြီးပါပြီ',
    planAssigned: 'အစီအစဉ် သတ်မှတ်ပြီးပါပြီ', exerciseSaved: 'လေ့ကျင့်ခန်း သိမ်းပြီးပါပြီ', exerciseDeleted: 'လေ့ကျင့်ခန်း ဖျက်ပြီးပါပြီ',
    planSaved: 'အစီအစဉ် သိမ်းပြီးပါပြီ', planDeleted: 'အစီအစဉ် ဖျက်ပြီးပါပြီ', announced: 'ကြေညာချက် တင်ပြီးပါပြီ',
    announcementDeleted: 'ကြေညာချက် ဖျက်ပြီးပါပြီ', checkedIn: 'ဝင်ရောက်ပြီးပါပြီ။ ကောင်းကောင်း ကျင့်ပါ! 💪',
    workoutDone: 'လေ့ကျင့်ခန်း ပြီးဆုံးပါပြီ! နောက်မှ ပြန်ဆုံမယ် 🔥', weightLogged: 'အလေးချိန် မှတ်ပြီးပါပြီ', goalSaved: 'ပန်းတိုင် သိမ်းပြီးပါပြီ',
    foodAdded: 'အစားအစာ ထည့်ပြီးပါပြီ', foodDeleted: 'အစားအစာ ဖယ်ပြီးပါပြီ', posted: 'အသိုင်းအဝိုင်းသို့ တင်ပြီးပါပြီ',
    postDeleted: 'ပို့စ် ဖျက်ပြီးပါပြီ', commented: 'မှတ်ချက် ထည့်ပြီးပါပြီ', liked: 'Like လုပ်ပြီး', unliked: 'Like ဖြုတ်ပြီး',
    codeCopied: 'ကုဒ် ကူးပြီးပါပြီ', demoReset: 'နမူနာဒေတာ ပြန်စပြီးပါပြီ', languageChanged: 'ဘာသာစကား ပြောင်းပြီးပါပြီ',
    gymSaved: 'ဂျင်အချက်အလက် သိမ်းပြီးပါပြီ', compressing: 'ဓာတ်ပုံ ပြင်ဆင်နေသည်…', photoReady: 'ဓာတ်ပုံ အဆင်သင့်',
  },
  errors: {
    notFound: 'ရှာမတွေ့ပါ။', invalidCode: 'ဤဂျင်ကုဒ် မရှိပါ။', expired: 'သင့်အသင်းဝင်သက်တမ်း ကုန်သွားပါပြီ။',
    alreadyCheckedIn: 'ယနေ့ ဝင်ရောက်ပြီးသား ဖြစ်ပါသည်။',
    exerciseInUse: 'ဤလေ့ကျင့်ခန်းကို အစီအစဉ်တွင် သုံးထားသည်။ အစီအစဉ်မှ အရင်ဖယ်ပါ။',
    noPlan: 'လေ့ကျင့်ခန်း အစီအစဉ် မသတ်မှတ်ရသေးပါ။', storageFull: 'သိုလှောင်ခန်း ပြည့်နေပါသည်။ ဓာတ်ပုံ အသေးကို စမ်းပါ။',
    required: 'အကွက်အားလုံး ဖြည့်ပါ။', photo: 'ဓာတ်ပုံကို ဖတ်မရပါ။',
  },
};

export default my;
