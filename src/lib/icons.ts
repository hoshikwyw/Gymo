/**
 * The Gymo icon set: thin line icons drawn on a 24-unit grid with round ends, one style for the
 * whole app. Pass them to IonIcon like any other icon: `<IonIcon icon={trash} />`.
 *
 * They take the text color around them. The line is 1.5 units thick; `--icon-stroke` in CSS makes
 * it a little heavier where icons are shown small (see theme/ios.css).
 */
const icon = (shapes: string) =>
  'data:image/svg+xml;utf8,' +
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'" +
  ` style='stroke-width:var(--icon-stroke,1.5)'>${shapes}</svg>`;

const line = (d: string) => `<path d='${d}'/>`;
const solid = (d: string) => `<path d='${d}' fill='currentColor'/>`;
const circle = (cx: number, cy: number, r: number) => `<circle cx='${cx}' cy='${cy}' r='${r}'/>`;
const dot = (cx: number, cy: number, r = 1) => `<circle cx='${cx}' cy='${cy}' r='${r}' fill='currentColor' stroke='none'/>`;
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='${r}'/>`;

const RING = circle(12, 12, 9);
const BUBBLE = 'M12 4c5 0 9 3.3 9 7.4s-4 7.4-9 7.4c-1.2 0-2.3-.2-3.3-.5L4.5 20.5l1-4C3.9 15.2 3 13.4 3 11.4 3 7.3 7 4 12 4z';
const HEART = 'M12 20.3C6.5 16.5 3 13.2 3 9.2A4.7 4.7 0 0 1 7.7 4.5c1.8 0 3.4 1 4.3 2.6.9-1.6 2.5-2.6 4.3-2.6A4.7 4.7 0 0 1 21 9.2c0 4-3.5 7.3-9 11.1z';
const EYE = line('M2.5 12C4.5 8 8 5.8 12 5.8s7.5 2.2 9.5 6.2c-2 4-5.5 6.2-9.5 6.2S4.5 16 2.5 12z') + circle(12, 12, 3);

// ---------- Check-in and QR ----------
export const qr = icon(
  line('M3 7V4.5A1.5 1.5 0 0 1 4.5 3H7M17 3h2.5A1.5 1.5 0 0 1 21 4.5V7M21 17v2.5a1.5 1.5 0 0 1-1.5 1.5H17M7 21H4.5A1.5 1.5 0 0 1 3 19.5V17') +
  box(6.5, 6.5, 4.2, 4.2, 0.8) + box(13.3, 6.5, 4.2, 4.2, 0.8) + box(6.5, 13.3, 4.2, 4.2, 0.8) +
  line('M13.6 13.6h1.8v1.8M17.5 13.6v0M13.6 17.5v0M17.5 15.7v1.8h-1.8'));
export const scan = icon(line('M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M2.5 12h19'));
/** The gate at the gym's door: a check-in or a visit. */
export const turnstile = icon(
  line('M4 21V6a3 3 0 0 1 6 0v15M2.5 21h9M10 6.8h10.3a1.2 1.2 0 0 1 0 2.4H10M10 10.6l7.7 6.1a1.2 1.2 0 0 1-1.5 1.9L10 13.7') + dot(7, 7.5, 1.1));
export const keypad = icon([5, 10, 15].map((y) => [6.5, 12, 17.5].map((x) => dot(x, y, 1.3)).join('')).join('') + dot(12, 20, 1.3));
export const printer = icon(line('M7 8V3.5h10V8M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 13.5h10v7H7z'));
export const refresh = icon(line('M20 4.8v4.7h-4.7M19.7 9.5A8.1 8.1 0 1 0 19.9 13.6'));

// ---------- Membership and billing ----------
export const memberCard = icon(box(2.5, 5, 19, 14, 2) + circle(8, 10.3, 1.9) + line('M4.9 16c.2-1.8 1.3-2.8 3.1-2.8s2.9 1 3.1 2.8M14.3 9.5h4.2M14.3 12h4.2M14.3 14.5h2.7'));
/** Money, as a coin with K for Kyat. */
export const coin = icon(RING + line('M9.6 8v8M15 8l-5.4 4.7M11.4 11.2l3.9 4.8'));
export const star = icon(line('M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z'));
export const medal = icon(circle(12, 15, 5.5) + line('M8.5 10.7L5.5 3h4l2.5 5M15.5 10.7L18.5 3h-4l-2.5 5M12 12.6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z'));
export const trophy = icon(line('M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5v1.5A3 3 0 0 0 7.8 10.4M16.5 6h3v1.5a3 3 0 0 1-3.3 2.9M12 13.5V17M8.5 20.5h7M9.5 20.5c0-2 1-3.5 2.5-3.5s2.5 1.5 2.5 3.5'));
export const bolt = icon(line('M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z'));
/** A ticket with a notch: a day pass. */
export const ticket = icon(line('M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5V10a2 2 0 0 0 0 4v2.5A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5V14a2 2 0 0 0 0-4zM14.5 6v2M14.5 11v2M14.5 16v2'));
/** A price tag with a hole: a discount. */
export const tag = icon(line('M3.5 12.1V4.5a1 1 0 0 1 1-1h7.6a1.5 1.5 0 0 1 1.06.44l7.4 7.4a1.5 1.5 0 0 1 0 2.12l-7.6 7.6a1.5 1.5 0 0 1-2.12 0l-7.4-7.4a1.5 1.5 0 0 1-.44-1.06z') + circle(8, 8, 1.4));
export const receipt = icon(line('M6.5 17V5a2 2 0 0 1 2-2H19a2 2 0 0 0-2 2v13.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 18.5V17h9v1.5a2.5 2.5 0 0 0 2.5 2.5M19 3a2 2 0 0 1 2 2v2h-4M9.5 7.5H14M9.5 10.5H14M9.5 13.5H12'));
export const lock = icon(box(5, 10.5, 14, 10.5, 2) + line('M8 10.5v-3a4 4 0 0 1 8 0v3M12 15.5v2') + dot(12, 14.8, 1.2));
export const hourglass = icon(line('M6 3h12M6 21h12M7.5 3v3.5c0 2.7 3 3.7 3 5.5s-3 2.8-3 5.5V21M16.5 3v3.5c0 2.7-3 3.7-3 5.5s3 2.8 3 5.5V21'));
export const pauseCircle = icon(RING + line('M9.8 9v6M14.2 9v6'));
export const playCircle = icon(RING + line('M10 8.6v6.8l5.4-3.4z'));

// ---------- Workouts and progress ----------
export const dumbbell = icon(
  box(5.5, 6, 3.2, 12, 1.4) + box(15.3, 6, 3.2, 12, 1.4) +
  line('M5.5 8.5h-.9a1.4 1.4 0 0 0-1.4 1.4v4.2a1.4 1.4 0 0 0 1.4 1.4h.9M18.5 8.5h.9a1.4 1.4 0 0 1 1.4 1.4v4.2a1.4 1.4 0 0 1-1.4 1.4h-.9M8.7 10.9h6.6M8.7 13.1h6.6M3.2 12H1.8M20.8 12h1.4'));
export const calendar = icon(box(3.5, 5, 17, 16, 2.5) + line('M3.5 9.5h17M8 3v4M16 3v4M8.8 15l2.3 2.3 4.2-4.5'));
export const calendarClosed = icon(box(3.5, 5, 17, 16, 2.5) + line('M3.5 9.5h17M8 3v4M16 3v4M9.8 13l4.4 4.4M14.2 13l-4.4 4.4'));
export const clock = icon(RING + line('M12 7v5l3.2 2'));
export const flame = icon(line('M12 21.5c-4 0-7-2.9-7-6.9 0-3 1.7-4.9 3-6.6.4 1.5 1 2.3 2 2.9-.3-3.4 1-6.4 3.5-8.4.2 3 1.5 4.6 3 6.5 1.4 1.7 2.5 3.3 2.5 5.6 0 4-3 6.9-7 6.9zM12 21.5c-1.9 0-3.2-1.3-3.2-3.1 0-2 1.8-2.9 3.2-5 1.4 2.1 3.2 3 3.2 5 0 1.8-1.3 3.1-3.2 3.1z'));
export const trendUp = icon(line('M3 17.5l6-6 4 4 8-8.5M15.5 7H21v5.5'));
export const flag = icon(line('M5.5 21V3.8M5.5 4.5c4-2.2 7.5 2 13 0v9c-5.5 2-9-2.2-13 0'));
export const meal = icon(line('M7.5 3v18M4.5 3v4.5a3 3 0 0 0 6 0V3M17.5 21V3c-2.2 1-3.5 3.5-3.5 7v3.5h3.5'));

// ---------- Community and alerts ----------
export const people = icon(
  circle(12, 8.5, 3.2) +
  line('M6 19.5c0-3.3 2.5-5.5 6-5.5s6 2.2 6 5.5zM7.2 5.6a2.6 2.6 0 1 0-.6 5M16.8 5.6a2.6 2.6 0 1 1 .6 5M5.6 13.3c-2.2.3-3.6 1.9-3.6 4.3h1.5M18.4 13.3c2.2.3 3.6 1.9 3.6 4.3h-1.5'));
export const feed = icon(line('M9 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.5A1.5 1.5 0 0 1 4.5 8H7M5 20a2 2 0 0 0 2-2V6a2 2 0 0 1 2-2M10.5 7.5H14V11h-3.5zM16.7 7.8h1.5M16.7 10.7h1.5M10.5 14h7.7M10.5 17h5'));
export const chat = icon(line(BUBBLE) + dot(8, 11.4) + dot(12, 11.4) + dot(16, 11.4));
export const reply = icon(line(BUBBLE));
/** A text message (SMS). */
export const textMessage = icon(line('M5.5 4h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-4.5 3.5V17a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 8.8h8M8 12.3h5'));
export const megaphone = icon(line('M3 10.5a2 2 0 0 1 2-2h3.5l7.5-4v14l-7.5-4H5a2 2 0 0 1-2-2zM8.5 8.5v6M5.8 14.5l1.2 5h2.7l-1.2-5M19 8.3l2-1.2M19.5 11.5h2.2M19 14.7l2 1.2'));
export const bell = icon(line('M12 4V2.8M6 10a6 6 0 0 1 12 0c0 4.5 1.5 6 2.2 7H3.8C4.5 16 6 14.5 6 10zM9.7 20a2.5 2.5 0 0 0 4.6 0'));
export const heart = icon(line(HEART));
export const heartFilled = icon(solid(HEART));
export const share = icon(line('M12 15V3M7.5 7.5L12 3l4.5 4.5M8 10.5H6.5a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2H16'));
export const call = icon(line('M5 3.5h3.3L10 8 7.8 9.6a12.5 12.5 0 0 0 6.6 6.6L16 14l4.5 1.7V19a2 2 0 0 1-2.1 2C10.2 20.5 3.5 13.8 3 5.6A2 2 0 0 1 5 3.5z'));

// ---------- Owner controls and system ----------
/** A shop front with an awning: a branch of the gym. */
export const branch = icon(line('M4 9.5V20h16V9.5M3 9.5L5 4h14l2 5.5M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5c0 1.4 1.1 2.5 2.5 2.5h3c1.4 0 2.5-1.1 2.5-2.5 0 1.4 1.1 2.5 2.5 2.5S21 10.9 21 9.5M10 20v-4.5h4V20'));
export const home = icon(line('M3.5 11.5L12 4l8.5 7.5M5.5 10v9A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-9M9.8 20.5V15a1 1 0 0 1 1-1h2.4a1 1 0 0 1 1 1v5.5'));
export const chart = icon(box(3, 4, 18, 16, 2) + line('M7.5 16.5v-3M10.5 16.5v-4.5M13.5 16.5v-3.5M16.5 16.5V11M7 9.5L10.5 8l3 1L17 7'));
export const person = icon(circle(12, 7.8, 4) + line('M4.5 20.5c.4-4 3.5-6.5 7.5-6.5s7.1 2.5 7.5 6.5'));
export const personAdd = icon(circle(10, 7.5, 3.8) + line('M3 20c.3-4 3.1-6.5 7-6.5 1.6 0 3 .4 4.1 1.1M18 13.5V20M14.75 16.75h6.5'));
export const phone = icon(box(6.5, 2.5, 11, 19, 2.5) + line('M10.5 5h3M10.5 19h3'));
export const key = icon(circle(8, 15.5, 4.5) + line('M11.2 12.3L20 3.5M16 7.5l3 3'));
export const unlink = icon(line('M10.2 6.8l1.7-1.7a4.3 4.3 0 0 1 6.1 6.1l-1.7 1.7M13.8 17.2l-1.7 1.7a4.3 4.3 0 0 1-6.1-6.1l1.7-1.7M4 4l16 16'));
export const more = icon(dot(5, 12, 1.6) + dot(12, 12, 1.6) + dot(19, 12, 1.6));
export const info = icon(RING + line('M12 11.2v5') + dot(12, 7.9, 1.1));
export const search = icon(circle(10.5, 10.5, 6.5) + line('M15.3 15.3l5.2 5.2'));
export const eye = icon(EYE);
export const eyeOff = icon(EYE + line('M4.5 4.5l15 15'));

// ---------- Actions ----------
export const add = icon(line('M12 5v14M5 12h14'));
export const edit = icon(line('M15.2 4.3a1.9 1.9 0 0 1 2.7 0l1.8 1.8a1.9 1.9 0 0 1 0 2.7L8.7 19.8l-5.2.7.7-5.2zM13 6.5l4.5 4.5'));
export const trash = icon(line('M4 6.5h16M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7M6 6.5l.8 12.1a2 2 0 0 0 2 1.9h6.4a2 2 0 0 0 2-1.9L18 6.5M10 10.5v6M14 10.5v6'));
export const undo = icon(line('M9 14.5L4.5 10 9 5.5M4.5 10h10a5 5 0 0 1 0 10H11'));
export const repeat = icon(line('M17 3.5l3 3-3 3M20 6.5H8.5A4.5 4.5 0 0 0 4 11v1M7 20.5l-3-3 3-3M4 17.5h11.5A4.5 4.5 0 0 0 20 13v-1'));
export const copy = icon(box(8.5, 8.5, 12, 12, 2) + line('M5.5 15.5H5A1.5 1.5 0 0 1 3.5 14V5A1.5 1.5 0 0 1 5 3.5h9A1.5 1.5 0 0 1 15.5 5v.5'));
export const download = icon(line('M12 3.5V15M7.5 10.5L12 15l4.5-4.5M4 17v1.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V17'));
export const upload = icon(line('M12 15V3.5M7.5 8L12 3.5 16.5 8M4 17v1.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V17'));
export const camera = icon(line('M3 8.5a2 2 0 0 1 2-2h2.3l1.3-2h6.8l1.3 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z') + circle(12, 12.9, 3.7));
export const cameraOff = icon(line('M9.7 4.5h5.7l1.3 2H19a2 2 0 0 1 2 2V17M18 19.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2M9.3 10.3a3.7 3.7 0 0 0 5.2 5.2M3.5 3.5l17 17'));
export const clear = icon(RING + line('M9 9l6 6M15 9l-6 6'));
export const check = icon(line('M5 12.5l4.7 4.7L19.5 7'));
export const cross = icon(line('M6.5 6.5l11 11M17.5 6.5l-11 11'));
export const checkCircle = icon(RING + line('M7.8 12.3l2.9 2.9 5.5-6'));
export const arrowRight = icon(line('M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5'));
export const arrowUp = icon(line('M12 19.5v-15M5.5 11L12 4.5l6.5 6.5'));
export const arrowDown = icon(line('M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5'));
export const chevronLeft = icon(line('M15 5l-7 7 7 7'));

// ---------- Settings ----------
export const globe = icon(RING + line('M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9S9.4 5.5 12 3z'));
export const sun = icon(circle(12, 12, 4) + line('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4'));
export const moon = icon(line('M20 14.3A8.3 8.3 0 0 1 9.7 4a8.3 8.3 0 1 0 10.3 10.3z'));
/** Half light, half dark: follows the phone. */
/** A small and a big letter: text size. */
export const textSize = icon(line('M3 19l4.5-11L12 19M4.6 15h5.8M13 19l5-13 5 13M14.8 14.5h6.4'));
export const contrast = icon(RING + solid('M12 3a9 9 0 0 1 0 18z'));
export const speaker = icon(line('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11'));
export const signOut = icon(line('M10 20.5H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h4M15.5 16.5 20 12l-4.5-4.5M20 12H9.5'));

export const chevronRight = icon(line('M9 5l7 7-7 7'));

/** No connection: the wifi arcs with a line through them. */
export const wifiOff = icon(
  line('M2.5 8.8a14 14 0 0 1 4.6-2.9') + line('M10.6 5.1A14 14 0 0 1 21.5 8.8') + line('M5.6 12.2a9 9 0 0 1 3.7-2.1') +
    line('M14.6 10.1a9 9 0 0 1 3.8 2.1') + line('M8.8 15.6a4.5 4.5 0 0 1 6.4 0') + dot(12, 19) + line('M3 3l18 18'),
);

/** Cash: a banknote with a coin mark in the middle. */
export const banknote = icon(box(2.5, 6, 19, 12, 2.5) + circle(12, 12, 2.5) + line('M6 9.5v5M18 9.5v5'));

export const minus = icon(line('M5 12h14'));

/** The shop: a shopping bag with handles. */
export const bag = icon(line('M5.5 8h13l-1 11.5a1.5 1.5 0 0 1-1.5 1.4H8a1.5 1.5 0 0 1-1.5-1.4zM9 10V6.5a3 3 0 0 1 6 0V10'));
export const gift = icon(box(3.5, 8, 17, 4, 1) + line('M5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12M12 8v13') +
  line('M12 8C10.5 5 8 3.8 6.8 5c-1.2 1.3.3 3 5.2 3zM12 8c1.5-3 4-4.2 5.2-3 1.2 1.3-.3 3-5.2 3z'));
/** A locker door: vents at the top and a handle. */
export const locker = icon(box(6, 2.5, 12, 19, 2) + line('M9 6h6M9 8.5h6M15 13v2.5'));
/** A wrench: equipment and repairs. */
export const wrench = icon(line('M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.1 2.1 0 0 1-3-3l9.4-9.4a4 4 0 0 0-2-2zM14.7 6.3l2.8-2.8a4 4 0 0 0-5.3 5.3'));
