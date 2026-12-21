import { BlocksAvatar } from '@winkfold/avatars/blocks';

/** The pack's friendly faces only: nobody should be given an angry or sad one. */
const FACES = [
  'bright-eyed', 'manic-glee', 'zen-bliss', 'shy-glance', 'wink-swagger', 'cheeky-bleb', 'ecstatic-pop',
  'sunny-grin', 'curious-tilt', 'cozy-doze', 'gentle-calm', 'starry-beam', 'thoughtful-hm',
];

const faceFor = (id: string) => {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `blocks/${FACES[hash % FACES.length]}`;
};

/**
 * A person's avatar: a face and color picked from their id, so it is the same on every screen
 * and stays when they change their name. Drawn on the phone; nothing is sent anywhere.
 * Decorative: the name is always written next to it. `animated` is for one large avatar, not lists.
 */
export default function UserAvatar({
  id, size = 40, animated = false, slot,
}: { id: string; size?: number; animated?: boolean; slot?: string }) {
  return (
    <BlocksAvatar
      name={id} avatar={faceFor(id)} colors="vivid" shape="circle" size={size} slot={slot}
      className="user-avatar" motion={animated ? 'auto' : 'off'} embedStyles={animated}
    />
  );
}
