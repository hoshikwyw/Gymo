/**
 * Profile pictures. A person's `avatar` is a library face on a color (`face:<pack>/<character>:#RRGGBB`),
 * a photo (`photo:<path>`; in the demo the photo itself), or nothing: then the automatic face, picked
 * from their id, is drawn. Only friendly faces are offered: nobody should look angry or sad.
 */

/** The automatic faces (Blocks), for people who have not picked a picture. */
export const AUTO_FACES = [
  'bright-eyed', 'manic-glee', 'zen-bliss', 'shy-glance', 'wink-swagger', 'cheeky-bleb', 'ecstatic-pop',
  'sunny-grin', 'curious-tilt', 'cozy-doze', 'gentle-calm', 'starry-beam', 'thoughtful-hm',
];

export const autoFace = (id: string) => {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `blocks/${AUTO_FACES[hash % AUTO_FACES.length]}`;
};

/** The library: each style with its friendly characters, in the order they are offered. */
export const AVATAR_PACKS: { pack: string; faces: string[] }[] = [
  { pack: 'blocks', faces: AUTO_FACES },
  { pack: 'profiles', faces: [
    'blue-boater', 'blue-visor', 'brush-pompadour', 'charcoal-fade', 'chestnut-fringe', 'combed-side-part', 'copper-side-part',
    'crown-tuft', 'felt-fedora', 'first-curl', 'flat-top', 'floppy-dog', 'flower-bob', 'golden-quiff', 'green-helmet',
    'grey-ball-cap', 'hero-side-part', 'hero-yellow-band', 'notched-fringe', 'rolled-quiff', 'round-frames', 'scalloped-bob',
    'silver-bun', 'square-frames', 'swept-bun', 'tabby-cat', 'temple-comb', 'victory-roll', 'warm-receding', 'yellow-bow',
    'yellow-hard-hat', 'bald-moustache',
  ] },
  { pack: 'doodles', faces: ['beaming', 'starry-grin', 'winking', 'sunglasses', 'heart-eyes', 'blissful', 'sparkling', 'smirking', 'tongue-out', 'shy'] },
  { pack: 'bloom', faces: ['chuckle', 'giddy', 'wink', 'peeking', 'smirk', 'drowsy'] },
  { pack: 'pixels', faces: [
    'headphones', 'ball-cap', 'beanie', 'shades', 'cat-ears', 'sprout', 'blossom', 'crown', 'goggles', 'bucket-hat', 'side-sweep',
    'spark', 'bow', 'beret', 'tilted-nap',
  ] },
  { pack: 'stamps', faces: ['beaming', 'delighted', 'wink', 'shades', 'smirk', 'stifled-laugh'] },
  { pack: 'blots', faces: ['yippee', 'hehe', 'starstruck', 'swoon', 'wink', 'mlem', 'sly', 'nom', 'smooch'] },
  { pack: 'bauhaus', faces: [
    'dawn', 'nova', 'glint', 'flare', 'streak', 'clover', 'cuppa', 'fizz', 'frill', 'pip', 'chime', 'fiddle', 'quill', 'torch',
    'skip', 'crimp', 'flint', 'notch', 'prong', 'slink', 'curl', 'drift', 'plop', 'vault', 'dizzy',
  ] },
];

/** Colors a library face can sit on. */
export const AVATAR_COLORS = ['#FF6A00', '#FA167F', '#743FE5', '#108DFB', '#00C2D1', '#00D85A', '#F5B700', '#64748B'];
/** In the People style the color is the skin, so it offers skin tones. */
export const SKIN_COLORS = ['#F7D7BC', '#EDBB92', '#D9A273', '#BF8457', '#9C6640', '#6E4630'];

/** Whether a color is light enough to need dark marks on it. */
export const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62;
};

export const colorsFor = (pack: string) => (pack === 'profiles' ? SKIN_COLORS : AVATAR_COLORS);

export const isLibraryFace = (id: string) => {
  const [pack, face] = id.split('/');
  return !!AVATAR_PACKS.find((p) => p.pack === pack)?.faces.includes(face);
};

/** What a person chose: a library face, a new photo (a data: URL to upload), or nothing (the automatic face). */
export type AvatarChoice = { kind: 'face'; id: string; color: string } | { kind: 'photo'; photo: string } | null;

export type ParsedAvatar = { kind: 'face'; id: string; color: string } | { kind: 'photo'; path: string } | null;

export function parseAvatar(value: string | null | undefined): ParsedAvatar {
  if (!value) return null;
  const face = /^face:([a-z]+\/[a-z0-9-]+):(#[0-9A-F]{6})$/.exec(value);
  if (face) return { kind: 'face', id: face[1], color: face[2] };
  if (value.startsWith('photo:') && value.length > 6) return { kind: 'photo', path: value.slice(6) };
  return null;
}

export const faceValue = (id: string, color: string) => `face:${id}:${color}`;
