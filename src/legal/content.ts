/**
 * Privacy policy, terms of use and the account deletion page, in English and Burmese.
 * DRAFT: have a lawyer and a native Burmese speaker review these before launch. Keep them true to
 * what the app does: when a feature changes what is collected or who sees it, update the text and
 * LEGAL_UPDATED. Gymo's contact phone is added from the database (gymo_support).
 */
import type { Lang } from '../i18n';

export const LEGAL_UPDATED = '2026-12-24';

export type LegalPage = 'privacy' | 'terms' | 'deleteAccount';
export interface LegalSection { h: string; p: string[] }

const en: Record<LegalPage, LegalSection[]> = {
  privacy: [
    {
      h: 'About this policy',
      p: [
        'Gymo is an app that gyms use to run their gym and that their members use to train. In this policy, “Gymo”, “we” and “us” mean the Gymo team.',
        'Your gym decides who it adds to Gymo and what it records about its members. Gymo stores that information for the gym and protects it as this policy describes.',
      ],
    },
    {
      h: 'What we collect',
      p: [
        'Your account: your name, your phone number and your password. The password is stored only as a scrambled code (a hash): nobody at Gymo or at your gym can read it.',
        'Records your gym keeps about members: membership dates, payments (amount, how it was paid, transaction numbers and payment screenshots), check-ins, paused memberships, renewal reminders, the workout plan the gym gave you, and which member brought you to the gym (and the free days they got for it).',
        'What you add yourself: workouts, body weight, height and goals, your food log, progress photos, and posts, comments and likes in your gym’s community.',
        'For gym owners: the gym’s name, address, phone, prices, opening hours and timetable, the wallet accounts members pay to, front-desk staff, and payments made to Gymo with their screenshots.',
        'Visitors on a day pass: the name, and the phone number if they give it, with the pass, its price and the days they came. The phone number is used only to see whether a visitor later became a member.',
        'A member’s birthday, if they or the gym add it: the day and month only, no year. It is used only so the gym can greet them on the day; the gym keeps a note of greetings sent.',
        'If you turn on notifications in the phone app: a code for your phone (a push token) and the app’s language, so Gymo can send you notifications. It is removed when you turn them off, log out or delete your account.',
        'Your language, look and sound settings stay on your phone. Gymo does not use advertising or tracking tools.',
        'So the front desk can work without internet, the owner’s and front-desk staff’s phones keep a copy of the gym’s members, plans and classes for up to 3 days, and keep check-ins, renewals and other actions done offline until they are sent. Logging out removes the copy.',
      ],
    },
    {
      h: 'Who can see it',
      p: [
        'Your gym’s owner and front-desk staff see members’ names, phone numbers, memberships, payments and check-ins. Front-desk staff do not see the gym’s income or reports.',
        'So they can coach you, your gym’s owner and front-desk staff also see your workouts, and the owner sees your body weight.',
        'Other members of your gym see your name, your posts, comments and likes, and the leaderboard. They do not see your phone number.',
        'Your progress photos and food log are only for you.',
        'The Gymo team sees gyms’ details, owners’ names and phone numbers, and payments made to Gymo, to run the service and to help you. We look at other information only when you ask us for help with it, or when the law requires it.',
        'Gymo’s data is stored on cloud servers run by our hosting provider, Supabase. We do not sell your information and do not share it with advertisers.',
        'Notifications to phones are delivered by Google’s Firebase Cloud Messaging. It receives your phone’s push token and the notification’s words, such as a renewal date or an announcement’s title, and nothing else.',
        'When the app crashes or something goes wrong, it sends an error report to Sentry, the service we use to find and fix bugs. A report says what went wrong and on which screen, with the app version and the type of phone and system. Names, phone numbers and other personal details are removed before it is sent. Reports are kept for up to 90 days.',
      ],
    },
    {
      h: 'Why we use it',
      p: ['To run the app’s features for you and your gym, keep accounts secure, take payments for Gymo plans, and answer your questions.'],
    },
    {
      h: 'How long we keep it',
      p: [
        'We keep your information while your account, or your gym’s account, exists.',
        'When you delete your account, your login and what you added yourself are deleted straight away. Copies in our backups are deleted when those backups expire.',
        'If you were a member, your gym keeps its own records of your membership, payments and visits until the gym removes them or deletes the gym.',
        'Payments made to Gymo are kept as Gymo’s financial records, also after a gym is deleted.',
      ],
    },
    {
      h: 'Your choices',
      p: [
        'You can change your name and phone number in the app, and delete your account from Settings at any time.',
        'Ask your gym to correct or remove the records it keeps about you. You can also contact Gymo.',
      ],
    },
    {
      h: 'Security',
      p: ['Gymo uses encrypted connections, stores passwords only as hashes, and checks on the server that each person sees only what their role allows and only their own gym.'],
    },
    {
      h: 'Children',
      p: ['Gymo is not meant for children under 13. If a child’s information was added, ask the gym or Gymo to remove it.'],
    },
    {
      h: 'Changes',
      p: ['When we change this policy, we update this page and the date at the top.'],
    },
  ],
  terms: [
    {
      h: 'Using Gymo',
      p: ['By using Gymo you agree to these terms. If you do not agree, please do not use the app.'],
    },
    {
      h: 'Your account',
      p: [
        'Each login belongs to one person and one phone number. Keep your password to yourself, and make sure what you enter is true.',
        'You are responsible for what happens with your login. Tell your gym, or Gymo, if you think someone else used it.',
      ],
    },
    {
      h: 'Gyms and owners',
      p: [
        'Gym owners are responsible for the members, staff and records they add, and for having their members’ agreement to keep that information in Gymo.',
        'Payments between members and their gym are between them. Gymo records them for the gym, but does not hold or move members’ money.',
      ],
    },
    {
      h: 'Gymo plans',
      p: [
        'Each gym pays Gymo a monthly price for its plan. A new gym gets a free trial first.',
        'Owners pay by mobile wallet and send a screenshot of the payment. Gymo confirms it and extends the paid time.',
        'If a gym has not paid 7 days after its paid time ends, the gym becomes read-only: nothing new can be saved, but nothing is deleted and data can still be seen and exported. Paying unlocks it.',
        'Payments are not refunded for unused time, unless Gymo made a mistake. Gymo may change prices; we tell owners before a new price applies to them.',
      ],
    },
    {
      h: 'Acceptable use',
      p: ['Do not use Gymo to break the law, to harass or mislead anyone, to post photos of people without their agreement, or to try to reach data that is not yours.'],
    },
    {
      h: 'What you post',
      p: ['What you post stays yours. You let Gymo store it and show it to the people in your gym, to run the app. Gym owners can remove posts in their gym.'],
    },
    {
      h: 'Health',
      p: ['Workouts, plans and tips in Gymo are not medical advice. Check with a doctor before you start training if you have a health condition, and stop if something hurts.'],
    },
    {
      h: 'The service',
      p: [
        'We work to keep Gymo running and your data safe, but we cannot promise it will always be available or free of mistakes. We may change or improve features.',
        'As far as the law allows, Gymo is not responsible for indirect losses, such as lost income, that come from using or not being able to use the app.',
      ],
    },
    {
      h: 'Ending',
      p: ['You can delete your account at any time. Gymo may suspend an account or gym that breaks these terms.'],
    },
    {
      h: 'Law and changes',
      p: ['These terms are governed by the laws of Myanmar. When we change them, we update this page and the date at the top.'],
    },
  ],
  deleteAccount: [
    {
      h: 'Delete your account in the app',
      p: [
        'Log in, open Settings (the More tab for gym owners and staff, the Me tab for members) and tap Delete account.',
        'Members: your login, workouts, body weight, food log, progress photos, posts, comments and likes are deleted. Your gym keeps its own records of your membership, payments and visits; ask the gym if you want those removed too.',
        'Front-desk staff: your login and your staff place are deleted. Payments and check-ins you recorded stay in the gym’s records.',
        'Gym owners: the whole gym is deleted, with its members, payments, workouts, posts and photos. Payments made to Gymo stay in Gymo’s records.',
      ],
    },
    {
      h: 'Without the app',
      p: ['Contact Gymo from the phone number you log in with and ask us to delete your account. We call you back on that number to make sure it is you, then delete it.'],
    },
  ],
};

const my: Record<LegalPage, LegalSection[]> = {
  privacy: [
    {
      h: 'ဤမူဝါဒ အကြောင်း',
      p: [
        'Gymo သည် ဂျင်များက ဂျင်ကို စီမံရန်နှင့် အသင်းဝင်များက လေ့ကျင့်ရန် သုံးသော app ဖြစ်ပါသည်။ ဤမူဝါဒတွင် “Gymo”၊ “ကျွန်ုပ်တို့” ဟူသည် Gymo အဖွဲ့ကို ဆိုလိုပါသည်။',
        'Gymo တွင် မည်သူ့ကို ထည့်မည်၊ အသင်းဝင်များအကြောင်း ဘာမှတ်တမ်းတင်မည်ကို သင့်ဂျင်က ဆုံးဖြတ်ပါသည်။ Gymo က ထိုအချက်အလက်များကို ဂျင်အတွက် သိမ်းဆည်းပြီး ဤမူဝါဒအတိုင်း ကာကွယ်ပါသည်။',
      ],
    },
    {
      h: 'ကျွန်ုပ်တို့ စုဆောင်းသည့် အချက်အလက်',
      p: [
        'သင့်အကောင့်: အမည်၊ ဖုန်းနံပါတ်နှင့် စကားဝှက်။ စကားဝှက်ကို ဖတ်၍မရသော ကုဒ် (hash) အဖြစ်သာ သိမ်းသဖြင့် Gymo နှင့် သင့်ဂျင်ရှိ မည်သူမျှ ဖတ်၍ မရပါ။',
        'ဂျင်က အသင်းဝင်များအတွက် ထားသည့် မှတ်တမ်း: အသင်းဝင် ရက်စွဲများ၊ ငွေပေးချေမှု (ပမာဏ၊ ပေးချေနည်း၊ လုပ်ငန်းစဉ်နံပါတ်နှင့် screenshot)၊ check-in၊ ခဏရပ်ခြင်း၊ သက်တမ်းတိုးရန် သတိပေးချက်၊ ဂျင်က ပေးသော လေ့ကျင့်ခန်း အစီအစဉ်နှင့် သင့်ကို ဂျင်သို့ ခေါ်လာသော အသင်းဝင် (၎င်းရရှိသော အခမဲ့ရက်များ)။',
        'သင်ကိုယ်တိုင် ထည့်သည်များ: လေ့ကျင့်ခန်း၊ ကိုယ်အလေးချိန်၊ အရပ်နှင့် ပန်းတိုင်၊ အစားအသောက် မှတ်တမ်း၊ တိုးတက်မှု ဓာတ်ပုံနှင့် ဂျင် community ရှိ ပို့စ်၊ မှတ်ချက်၊ like များ။',
        'ဂျင်ပိုင်ရှင်များအတွက်: ဂျင်အမည်၊ လိပ်စာ၊ ဖုန်း၊ ဈေးနှုန်း၊ ဖွင့်ချိန်နှင့် အချိန်ဇယား၊ အသင်းဝင်များ ငွေလွှဲရမည့် wallet အကောင့်များ၊ ကောင်တာ ဝန်ထမ်းများနှင့် Gymo သို့ ပေးချေမှုများနှင့် ၎င်းတို့၏ screenshot။',
        'နေ့စဉ် လက်မှတ်ဖြင့် လာသော ဧည့်သည်များ: အမည်၊ ပေးလျှင် ဖုန်းနံပါတ်၊ လက်မှတ်၊ ဈေးနှုန်းနှင့် လာရောက်ခဲ့သော ရက်များ။ ဖုန်းနံပါတ်ကို ဧည့်သည် နောက်ပိုင်း အသင်းဝင် ဖြစ်မဖြစ် သိရန်သာ သုံးပါသည်။',
        'အသင်းဝင်၏ မွေးနေ့ (သူ သို့မဟုတ် ဂျင်က ထည့်လျှင်): ရက်နှင့် လ သာ၊ နှစ် မပါ။ မွေးနေ့တွင် ဂျင်က ဆုတောင်းနိုင်ရန်သာ အသုံးပြုပြီး ပို့ခဲ့သော ဆုတောင်းစာများကို မှတ်ထားပါသည်။',
        'ဖုန်း app တွင် အသိပေးချက်များ ဖွင့်ထားလျှင်: Gymo က အသိပေးချက် ပို့နိုင်ရန် သင့်ဖုန်း၏ ကုဒ် (push token) နှင့် app ၏ ဘာသာစကား။ အသိပေးချက် ပိတ်လျှင်၊ log out လုပ်လျှင် သို့မဟုတ် အကောင့် ဖျက်လျှင် ဖယ်ရှားပါသည်။',
        'ဘာသာစကား၊ အသွင်အပြင်နှင့် အသံ ဆက်တင်များ သင့်ဖုန်းထဲတွင်သာ ရှိပါသည်။ Gymo သည် ကြော်ငြာ သို့မဟုတ် ခြေရာခံ ကိရိယာ မသုံးပါ။',
        'အင်တာနက်မရှိဘဲ ကောင်တာ အလုပ်လုပ်နိုင်ရန် ပိုင်ရှင်နှင့် ကောင်တာ ဝန်ထမ်းများ၏ ဖုန်းတွင် ဂျင်၏ အသင်းဝင်များ၊ အစီအစဉ်များနှင့် အတန်းများ၏ မိတ္တူကို ၃ ရက်အထိ သိမ်းထားပြီး အင်တာနက်မရှိစဉ် လုပ်ခဲ့သော check-in၊ သက်တမ်းတိုးမှုနှင့် အခြားလုပ်ဆောင်ချက်များကို ပို့ပြီးသည်အထိ သိမ်းထားပါသည်။ Log out လုပ်လျှင် မိတ္တူကို ဖယ်ရှားပါသည်။',
      ],
    },
    {
      h: 'မည်သူ မြင်နိုင်သနည်း',
      p: [
        'ဂျင်ပိုင်ရှင်နှင့် ကောင်တာ ဝန်ထမ်းများသည် အသင်းဝင်များ၏ အမည်၊ ဖုန်းနံပါတ်၊ အသင်းဝင်ခြင်း၊ ငွေပေးချေမှုနှင့် check-in များကို မြင်ရပါသည်။ ကောင်တာ ဝန်ထမ်းများသည် ဂျင်၏ ဝင်ငွေနှင့် အစီရင်ခံစာများကို မမြင်ရပါ။',
        'သင့်ကို လမ်းညွှန်နိုင်ရန် ဂျင်ပိုင်ရှင်နှင့် ကောင်တာ ဝန်ထမ်းများသည် သင့်လေ့ကျင့်ခန်းများကို မြင်ရပြီး ပိုင်ရှင်သည် ကိုယ်အလေးချိန်ကိုလည်း မြင်ရပါသည်။',
        'ဂျင်ရှိ အခြားအသင်းဝင်များသည် သင့်အမည်၊ ပို့စ်၊ မှတ်ချက်၊ like များနှင့် အဆင့်ဇယားကို မြင်ရပါသည်။ သင့်ဖုန်းနံပါတ်ကို မမြင်ရပါ။',
        'တိုးတက်မှု ဓာတ်ပုံနှင့် အစားအသောက် မှတ်တမ်းကို သင်တစ်ဦးတည်းသာ မြင်ရပါသည်။',
        'Gymo အဖွဲ့သည် ဝန်ဆောင်မှု လည်ပတ်ရန်နှင့် ကူညီရန် ဂျင်အချက်အလက်၊ ပိုင်ရှင်၏ အမည်နှင့် ဖုန်း၊ Gymo သို့ ပေးချေမှုများကို မြင်ရပါသည်။ အခြားအချက်အလက်များကို သင် အကူအညီ တောင်းသည့်အခါ သို့မဟုတ် ဥပဒေအရ လိုအပ်သည့်အခါသာ ကြည့်ပါသည်။',
        'Gymo ၏ ဒေတာကို hosting ဝန်ဆောင်မှုပေးသူ Supabase ၏ cloud server များတွင် သိမ်းပါသည်။ သင့်အချက်အလက်ကို မရောင်းပါ၊ ကြော်ငြာသူများနှင့် မမျှဝေပါ။',
        'ဖုန်းများသို့ အသိပေးချက်များကို Google ၏ Firebase Cloud Messaging မှ ပို့ပေးပါသည်။ ၎င်းသည် သင့်ဖုန်း၏ push token နှင့် သက်တမ်းတိုးရက် သို့မဟုတ် ကြေညာချက် ခေါင်းစဉ်ကဲ့သို့ အသိပေးချက်၏ စာသားကိုသာ ရရှိပါသည်။',
        'App ပျက်သွားလျှင် သို့မဟုတ် တစ်ခုခု မှားယွင်းလျှင် ချို့ယွင်းချက်များကို ရှာဖွေပြင်ဆင်ရန် ကျွန်ုပ်တို့ သုံးသော Sentry ဝန်ဆောင်မှုသို့ error report ပို့ပါသည်။ report တွင် ဘာမှားသည်၊ မည်သည့် စာမျက်နှာတွင် ဖြစ်သည်နှင့် app ဗားရှင်း၊ ဖုန်းအမျိုးအစားနှင့် စနစ်တို့ ပါဝင်ပါသည်။ မပို့မီ အမည်၊ ဖုန်းနံပါတ်နှင့် အခြား ကိုယ်ရေးအချက်အလက်များကို ဖယ်ရှားပါသည်။ report များကို ရက် ၉၀ အထိ သိမ်းပါသည်။',
      ],
    },
    {
      h: 'အဘယ်ကြောင့် သုံးသနည်း',
      p: ['သင်နှင့် သင့်ဂျင်အတွက် app ၏ လုပ်ဆောင်ချက်များ လည်ပတ်ရန်၊ အကောင့်များ လုံခြုံစေရန်၊ Gymo အစီအစဉ် ငွေပေးချေမှု လက်ခံရန်နှင့် မေးခွန်းများ ဖြေရန် ဖြစ်ပါသည်။'],
    },
    {
      h: 'မည်မျှကြာ သိမ်းသနည်း',
      p: [
        'သင့်အကောင့် သို့မဟုတ် သင့်ဂျင်အကောင့် ရှိနေသရွေ့ သိမ်းထားပါသည်။',
        'အကောင့်ဖျက်လျှင် သင့်အကောင့်နှင့် သင်ကိုယ်တိုင် ထည့်ခဲ့သည်များကို ချက်ချင်း ဖျက်ပါသည်။ backup ထဲရှိ မိတ္တူများသည် ထို backup သက်တမ်းကုန်သည့်အခါ ပျက်ပါသည်။',
        'အသင်းဝင် ဖြစ်ခဲ့လျှင် သင်၏ အသင်းဝင်ခြင်း၊ ငွေပေးချေမှုနှင့် လာရောက်မှု မှတ်တမ်းများကို ဂျင်က ဖယ်ရှားသည် သို့မဟုတ် ဂျင်ကို ဖျက်သည်အထိ ဂျင်က ဆက်ထားပါသည်။',
        'Gymo သို့ ပေးချေမှုများကို ဂျင်ဖျက်ပြီးနောက်တွင်လည်း Gymo ၏ ငွေစာရင်း မှတ်တမ်းအဖြစ် ထားပါသည်။',
      ],
    },
    {
      h: 'သင့်ရွေးချယ်မှုများ',
      p: [
        'App ထဲတွင် အမည်နှင့် ဖုန်းနံပါတ် ပြောင်းနိုင်ပြီး ဆက်တင်မှ အကောင့်ကို အချိန်မရွေး ဖျက်နိုင်ပါသည်။',
        'ဂျင်က ထားသော မှတ်တမ်းများ ပြင်ရန် သို့မဟုတ် ဖယ်ရှားရန် ဂျင်ကို ပြောပါ။ Gymo ကိုလည်း ဆက်သွယ်နိုင်ပါသည်။',
      ],
    },
    {
      h: 'လုံခြုံရေး',
      p: ['Gymo သည် စာဝှက်ထားသော ချိတ်ဆက်မှုများ သုံးပြီး စကားဝှက်ကို hash အဖြစ်သာ သိမ်းကာ လူတိုင်း မိမိ၏ အခန်းကဏ္ဍ ခွင့်ပြုသည်များနှင့် မိမိဂျင်ကိုသာ မြင်ရကြောင်း server တွင် စစ်ဆေးပါသည်။'],
    },
    {
      h: 'ကလေးများ',
      p: ['Gymo သည် အသက် ၁၃ နှစ်အောက် ကလေးများအတွက် မဟုတ်ပါ။ ကလေး၏ အချက်အလက် ထည့်ထားမိလျှင် ဖယ်ရှားရန် ဂျင် သို့မဟုတ် Gymo ကို ပြောပါ။'],
    },
    {
      h: 'ပြောင်းလဲမှုများ',
      p: ['ဤမူဝါဒကို ပြောင်းသည့်အခါ ဤစာမျက်နှာနှင့် အပေါ်ရှိ ရက်စွဲကို ပြင်ပါမည်။'],
    },
  ],
  terms: [
    {
      h: 'Gymo အသုံးပြုခြင်း',
      p: ['Gymo ကို သုံးခြင်းဖြင့် ဤစည်းကမ်းများကို သဘောတူပါသည်။ သဘောမတူပါက app ကို မသုံးပါနှင့်။'],
    },
    {
      h: 'သင့်အကောင့်',
      p: [
        'အကောင့်တစ်ခုသည် လူတစ်ဦးနှင့် ဖုန်းနံပါတ်တစ်ခုအတွက် ဖြစ်ပါသည်။ စကားဝှက်ကို မိမိတစ်ဦးတည်း သိထားပြီး ထည့်သော အချက်အလက်များ မှန်ကန်ပါစေ။',
        'သင့်အကောင့်ဖြင့် ဖြစ်ပျက်သမျှအတွက် သင် တာဝန်ရှိပါသည်။ အခြားသူ သုံးသွားသည်ဟု ထင်လျှင် ဂျင် သို့မဟုတ် Gymo ကို ပြောပါ။',
      ],
    },
    {
      h: 'ဂျင်နှင့် ပိုင်ရှင်များ',
      p: [
        'ဂျင်ပိုင်ရှင်များသည် မိမိထည့်သော အသင်းဝင်၊ ဝန်ထမ်းနှင့် မှတ်တမ်းများအတွက်နှင့် ထိုအချက်အလက်များ Gymo တွင် ထားရန် အသင်းဝင်များ၏ သဘောတူညီချက် ရရှိရန် တာဝန်ရှိပါသည်။',
        'အသင်းဝင်နှင့် ဂျင်ကြား ငွေပေးချေမှုများသည် ၎င်းတို့နှစ်ဦးကြား ကိစ္စ ဖြစ်ပါသည်။ Gymo က ဂျင်အတွက် မှတ်တမ်းတင်သော်လည်း အသင်းဝင်များ၏ ငွေကို မကိုင်ပါ၊ မလွှဲပါ။',
      ],
    },
    {
      h: 'Gymo အစီအစဉ်များ',
      p: [
        'ဂျင်တိုင်းသည် ၎င်း၏ အစီအစဉ်အတွက် လစဉ်ဈေးနှုန်းကို Gymo သို့ ပေးချေပါသည်။ ဂျင်အသစ်များ အခမဲ့ စမ်းသုံးကာလ အရင်ရပါသည်။',
        'ပိုင်ရှင်များသည် mobile wallet ဖြင့် ပေးချေပြီး screenshot ပို့ပါသည်။ Gymo က အတည်ပြုပြီး ပေးချေပြီးကာလကို တိုးပေးပါသည်။',
        'ပေးချေပြီးကာလ ကုန်ပြီး ၇ ရက်အတွင်း မပေးချေပါက ဂျင်သည် ကြည့်ရုံသာ ဖြစ်သွားပါမည်: အသစ် မသိမ်းနိုင်သော်လည်း ဘာမှ မဖျက်ပါ၊ ဒေတာကို ကြည့်နိုင်ပြီး ထုတ်ယူနိုင်ပါသည်။ ပေးချေလျှင် ပြန်ဖွင့်ပါမည်။',
        'Gymo က အမှားလုပ်မိခြင်း မဟုတ်လျှင် မသုံးရသေးသော ကာလအတွက် ငွေ ပြန်မအမ်းပါ။ Gymo က ဈေးနှုန်း ပြောင်းနိုင်ပြီး ဈေးနှုန်းသစ် မသက်ရောက်မီ ပိုင်ရှင်များကို အသိပေးပါမည်။',
      ],
    },
    {
      h: 'ခွင့်ပြုသော အသုံးပြုမှု',
      p: ['ဥပဒေချိုးဖောက်ရန်၊ မည်သူ့ကိုမဆို နှောင့်ယှက်ရန် သို့မဟုတ် လှည့်စားရန်၊ သဘောတူညီချက်မရှိဘဲ လူများ၏ ဓာတ်ပုံ တင်ရန် သို့မဟုတ် မိမိမဟုတ်သော ဒေတာကို ရယူရန် Gymo ကို မသုံးပါနှင့်။'],
    },
    {
      h: 'သင် တင်သည်များ',
      p: ['သင် တင်သည်များ သင့်ပိုင် ဖြစ်ပါသည်။ App လည်ပတ်ရန် Gymo က သိမ်းပြီး သင့်ဂျင်ရှိ လူများကို ပြခွင့် ပေးပါသည်။ ဂျင်ပိုင်ရှင်များသည် မိမိဂျင်ရှိ ပို့စ်များကို ဖယ်ရှားနိုင်ပါသည်။'],
    },
    {
      h: 'ကျန်းမာရေး',
      p: ['Gymo ရှိ လေ့ကျင့်ခန်း၊ အစီအစဉ်နှင့် အကြံပြုချက်များသည် ဆေးဘက်ဆိုင်ရာ အကြံဉာဏ် မဟုတ်ပါ။ ကျန်းမာရေး ပြဿနာ ရှိလျှင် မလေ့ကျင့်မီ ဆရာဝန်နှင့် တိုင်ပင်ပြီး နာကျင်လျှင် ရပ်ပါ။'],
    },
    {
      h: 'ဝန်ဆောင်မှု',
      p: [
        'Gymo လည်ပတ်နေစေရန်နှင့် ဒေတာ လုံခြုံစေရန် ကြိုးစားသော်လည်း အမြဲ အသုံးပြုနိုင်မည် သို့မဟုတ် အမှားကင်းမည်ဟု ကတိမပေးနိုင်ပါ။ လုပ်ဆောင်ချက်များကို ပြောင်းလဲ သို့မဟုတ် တိုးတက်အောင် လုပ်နိုင်ပါသည်။',
        'ဥပဒေ ခွင့်ပြုသလောက်၊ app ကို သုံးခြင်း သို့မဟုတ် မသုံးနိုင်ခြင်းကြောင့် ဖြစ်သော ဝင်ငွေဆုံးရှုံးမှုကဲ့သို့ သွယ်ဝိုက်ဆုံးရှုံးမှုများအတွက် Gymo တာဝန်မရှိပါ။',
      ],
    },
    {
      h: 'ရပ်စဲခြင်း',
      p: ['အကောင့်ကို အချိန်မရွေး ဖျက်နိုင်ပါသည်။ ဤစည်းကမ်းများကို ချိုးဖောက်သော အကောင့် သို့မဟုတ် ဂျင်ကို Gymo က ရပ်ဆိုင်းနိုင်ပါသည်။'],
    },
    {
      h: 'ဥပဒေနှင့် ပြောင်းလဲမှုများ',
      p: ['ဤစည်းကမ်းများကို မြန်မာနိုင်ငံ ဥပဒေများဖြင့် အုပ်ချုပ်ပါသည်။ ပြောင်းလဲသည့်အခါ ဤစာမျက်နှာနှင့် အပေါ်ရှိ ရက်စွဲကို ပြင်ပါမည်။'],
    },
  ],
  deleteAccount: [
    {
      h: 'App ထဲတွင် အကောင့် ဖျက်ရန်',
      p: [
        'ဝင်ပြီး ဆက်တင်ကို ဖွင့်ကာ (ဂျင်ပိုင်ရှင်နှင့် ဝန်ထမ်းများအတွက် နောက်ထပ် tab၊ အသင်းဝင်များအတွက် ကျွန်ုပ် tab) အကောင့် ဖျက်မည် ကို နှိပ်ပါ။',
        'အသင်းဝင်များ: သင့်အကောင့်၊ လေ့ကျင့်ခန်း၊ ကိုယ်အလေးချိန်၊ အစားအသောက် မှတ်တမ်း၊ တိုးတက်မှု ဓာတ်ပုံ၊ ပို့စ်၊ မှတ်ချက်နှင့် like များ ပျက်ပါမည်။ ဂျင်သည် သင်၏ အသင်းဝင်ခြင်း၊ ငွေပေးချေမှုနှင့် လာရောက်မှု မှတ်တမ်းများကို ဆက်ထားပါမည်။ ၎င်းတို့ကိုပါ ဖယ်ရှားလိုလျှင် ဂျင်ကို ပြောပါ။',
        'ကောင်တာ ဝန်ထမ်းများ: သင့်အကောင့်နှင့် ဝန်ထမ်းနေရာ ပျက်ပါမည်။ သင် မှတ်တမ်းတင်ခဲ့သော ငွေပေးချေမှုနှင့် check-in များ ဂျင်မှတ်တမ်းတွင် ကျန်ပါမည်။',
        'ဂျင်ပိုင်ရှင်များ: ဂျင်တစ်ခုလုံးကို အသင်းဝင်၊ ငွေပေးချေမှု၊ လေ့ကျင့်ခန်း၊ ပို့စ်နှင့် ဓာတ်ပုံများနှင့်အတူ ဖျက်ပါမည်။ Gymo သို့ ပေးချေမှုများ Gymo ၏ မှတ်တမ်းတွင် ကျန်ပါမည်။',
      ],
    },
    {
      h: 'App မပါဘဲ',
      p: ['သင် ဝင်သည့် ဖုန်းနံပါတ်မှ Gymo ကို ဆက်သွယ်ပြီး အကောင့် ဖျက်ရန် တောင်းဆိုပါ။ သင်ကိုယ်တိုင် ဖြစ်ကြောင်း သေချာစေရန် ထိုနံပါတ်သို့ ပြန်ခေါ်ပြီးမှ ဖျက်ပါမည်။'],
    },
  ],
};

export const legalText = (page: LegalPage, lang: Lang): LegalSection[] => (lang === 'my' ? my : en)[page];
