const en = {
  app: { slogan: 'Train together. Grow together.' },
  common: {
    save: 'Save', cancel: 'Cancel', delete: 'Delete', add: 'Add', edit: 'Edit', close: 'Close', search: 'Search',
    call: 'Call', viber: 'Viber', done: 'Done', today: 'Today', kg: 'kg', cm: 'cm', kcal: 'kcal', optional: 'optional',
    confirmDelete: 'Delete this? This cannot be undone.', yes: 'Yes', no: 'No', none: 'None', days: '{{count}} days', days_one: '{{count}} day',
    language: 'Language', logout: 'Log out',
  },
  auth: {
    welcome: 'Welcome to Gymo',
    demoTitle: 'Demo accounts',
    demoHint: 'Pick an account to try the app. Real login comes when the backend is connected.',
    owner: 'Gym owner', member: 'Member',
    joinTitle: 'Join your gym',
    joinHint: 'Ask your gym for its join code.',
    code: 'Gym code', name: 'Your name', phone: 'Phone number',
    join: 'Join gym', resetDemo: 'Reset demo data',
  },
  tabs: {
    dashboard: 'Home', members: 'Members', workouts: 'Workouts', more: 'More',
    today: 'Today', progress: 'Progress', community: 'Community', me: 'Me',
  },
  time: {
    justNow: 'just now', minutesAgo: '{{count}} minutes ago', minutesAgo_one: '1 minute ago',
    hoursAgo: '{{count}} hours ago', hoursAgo_one: '1 hour ago', yesterday: 'yesterday', daysAgo: '{{count}} days ago',
  },
  status: { active: 'Active', expiring: 'Expiring', expired: 'Expired', none: 'Not paid' },
  dashboard: {
    activeMembers: 'Active members', checkInsToday: 'Check-ins today', expiringSoon: 'Expiring in 7 days',
    incomeMonth: 'Income this month', expiringList: 'Renew soon', noExpiring: 'No memberships expiring this week 🎉',
    recentCheckIns: 'Today’s check-ins', noCheckIns: 'Nobody has checked in yet today.',
    daysLeft: '{{count}} days left', daysLeft_one: '{{count}} day left', expiredAgo: 'Expired {{count}} days ago', expiredAgo_one: 'Expired yesterday', endsToday: 'Ends today',
  },
  members: {
    title: 'Members', add: 'Add member', filterAll: 'All', noMembers: 'No members found.',
    membership: 'Membership', endsOn: 'Ends {{date}}', renew: 'Renew membership', months: '{{count}} months', months_one: '{{count}} month',
    month: '1 month', amount: 'Amount (Ks)', method: 'Paid with', payments: 'Payment history', noPayments: 'No payments yet.',
    plan: 'Workout plan', assignPlan: 'Assign plan', noPlan: 'No plan', remove: 'Remove member', goal: 'Goal',
    joined: 'Joined {{date}}', newEnd: 'New end date',
  },
  pay: { cash: 'Cash', kbzpay: 'KBZPay', wavepay: 'WavePay', ayapay: 'AYA Pay' },
  workouts: {
    exercises: 'Exercises', plans: 'Plans', addExercise: 'Add exercise', editExercise: 'Edit exercise',
    name: 'Name (English)', nameMy: 'Name (Burmese)', muscle: 'Muscle group', video: 'Video link', notes: 'Notes',
    addPlan: 'New plan', editPlan: 'Edit plan', planName: 'Plan name', level: 'Level', addDay: 'Add day',
    dayTitle: 'Day title', addItem: 'Add exercise', sets: 'Sets', reps: 'Reps', dayN: 'Day {{n}}',
    daysCount: '{{count}} days', daysCount_one: '{{count}} day', membersOnPlan: '{{count}} members', membersOnPlan_one: '{{count}} member', noExercises: 'No exercises yet.',
    noPlans: 'No plans yet.', pickExercise: 'Pick exercise', removeDay: 'Remove day',
    watchVideo: 'Watch video', deletePlan: 'Delete plan', deleteExercise: 'Delete exercise', emptyDay: 'No exercises in this day yet.',
    planHint: 'A plan repeats its days in order. Members see the next day on their Today tab.',
  },
  muscle: {
    chest: 'Chest', back: 'Back', legs: 'Legs', shoulders: 'Shoulders', arms: 'Arms', core: 'Core', cardio: 'Cardio',
    full: 'Full body',
  },
  level: { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' },
  more: {
    gym: 'Gym', gymCode: 'Join code', gymCodeHint: 'Share this code so members can join from their phone.',
    pricing: 'Membership prices', announcements: 'Announcements', newAnnouncement: 'New announcement',
    title: 'Title', body: 'Message', noAnnouncements: 'No announcements yet.', copyCode: 'Copy code',
    gymName: 'Gym name', address: 'Address', editGym: 'Edit gym info',
    phone: 'Phone', addPrice: 'Add price option', monthsLabel: 'Months', priceLabel: 'Price (Ks)', share: 'Share',
    shareText: 'Join {{gym}} on Gymo! Use gym code: {{code}}',
  },
  today: {
    hello: 'Hi, {{name}} 👋', membership: 'Membership', daysLeft: '{{count}} days left', daysLeft_one: '{{count}} day left', expired: 'Membership expired',
    renewHint: 'Please renew at the front desk.', checkIn: 'Check in', checkedIn: 'Checked in today',
    workout: 'Today’s workout', noPlan: 'Your coach hasn’t assigned a plan yet.', finish: 'Finish workout',
    progress: '{{done}} of {{total}} done', announcements: 'From your gym', streak: '{{count}}-day streak 🔥',
    visitsMonth: '{{count}} visits this month', visitsMonth_one: '{{count}} visit this month', doneToday: 'Great job! Today’s workout is done 🎉', nextUp: 'Next time: {{title}}',
    startAnother: 'Do another workout', callGym: 'Contact gym', pickOne: 'Tick at least one exercise first.',
    noMembership: 'No active membership', setsReps: '{{sets}} sets × {{reps}}',
  },
  progress: {
    body: 'Body', food: 'Food', weight: 'Weight', waist: 'Waist', logWeight: 'Log weight', goal: 'My goal',
    goalText: 'What is your goal?', goalWeight: 'Goal weight (kg)', setGoal: 'Set goal', noLogs: 'No weight logged yet.',
    change: '{{value}} kg since start', toGoal: '{{value}} kg to goal', height: 'Height (cm)',
    addFood: 'Add food', foodName: 'Food', meal: 'Meal', quickPick: 'Myanmar foods', totalToday: 'Today: {{kcal}} kcal',
    noFood: 'Nothing logged today.', noFoodDay: 'Nothing logged on this day.', photo: 'Photo', kcalApprox: 'Calories are approximate.', bmi: 'BMI',
    goalLine: 'Goal', sinceStart: 'kg since start', kgToGoal: 'kg to goal', now: 'Now', noGoal: 'No goal yet. Set one to stay motivated!', history: 'Weigh-ins',
    needHeight: 'Add your height in Me to see your BMI.', chartTitle: 'Weight (kg)', removePhoto: 'Remove photo',
    bmiUnder: 'Underweight', bmiNormal: 'Healthy', bmiOver: 'Overweight', bmiObese: 'Obese', prevDay: 'Previous day', nextDay: 'Next day',
    weightKg: 'Weight (kg)', waistCm: 'Waist (cm)', addFirstWeight: 'Log your weight to start your chart.',
  },
  meal: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' },
  community: {
    title: 'Community', newPost: 'New post', whatsUp: 'Share your food, progress or goal…', post: 'Post',
    addPhoto: 'Add photo', comments: 'Comments', writeComment: 'Write a comment…', noPosts: 'Be the first to post!',
    filterAll: 'All',
    coach: 'Coach', deletePost: 'Delete post', deleteComment: 'Delete comment', shareProgress: 'Share to community',
    progressText: 'Now {{weight}} kg ({{change}} kg since I started) 💪', likes: '{{count}} likes', likes_one: '{{count}} like',
    commentsCount: '{{count}} comments', commentsCount_one: '{{count}} comment', send: 'Send', like: 'Like', onlyGym: 'Only members of your gym can see posts.',
  },
  kind: { food: '🍛 Food', progress: '📈 Progress', goal: '🎯 Goal', general: '💬 General' },
  me: { profile: 'Profile', name: 'Name', phone: 'Phone', gym: 'My gym', workoutsDone: 'Workouts done', editProfile: 'Edit profile', visits: 'Gym visits', myPayments: 'My payments' },
  toast: {
    working: 'Working…', saving: 'Saving…', saved: 'Saved', error: 'Something went wrong. Please try again.',
    welcome: 'Welcome, {{name}}!', joined: 'You joined {{gym}}!', loggedOut: 'Logged out',
    memberAdded: 'Member added', memberRemoved: 'Member removed', renewed: 'Membership renewed until {{date}}',
    planAssigned: 'Plan assigned', exerciseSaved: 'Exercise saved', exerciseDeleted: 'Exercise deleted',
    planSaved: 'Plan saved', planDeleted: 'Plan deleted', announced: 'Announcement posted',
    announcementDeleted: 'Announcement deleted', checkedIn: 'Checked in. Have a great workout! 💪',
    workoutDone: 'Workout complete! See you next time 🔥', weightLogged: 'Weight logged', goalSaved: 'Goal saved',
    foodAdded: 'Food added', foodDeleted: 'Food removed', posted: 'Posted to the community',
    postDeleted: 'Post deleted', commentDeleted: 'Comment deleted', commented: 'Comment added', liked: 'Liked', unliked: 'Like removed',
    codeCopied: 'Code copied', demoReset: 'Demo data reset', languageChanged: 'Language changed',
    gymSaved: 'Gym info saved', profileSaved: 'Profile saved', compressing: 'Preparing photo…', photoReady: 'Photo ready',
  },
  errors: {
    notFound: 'Not found.', invalidCode: 'This gym code does not exist.', expired: 'Your membership has expired.',
    alreadyCheckedIn: 'You already checked in today.', exerciseInUse: 'This exercise is used in a plan. Remove it from the plan first.',
    noPlan: 'No workout plan assigned.', storageFull: 'Storage is full. Try a smaller photo.', required: 'Please fill in all fields.',
    photo: 'Could not read that photo.',
  },
};

export default en;

/**
 * Shape every language must match. English singular forms (`key_one`, used when count is 1) are
 * left out: Burmese has no plural forms, so i18next falls back to the plain key for every count.
 */
type DeepString<T> = {
  [K in keyof T as K extends `${string}_one` ? never : K]: T[K] extends string ? string : DeepString<T[K]>;
};
export type Translation = DeepString<typeof en>;
