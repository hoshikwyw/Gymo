import { BlocksAvatar } from '@winkfold/avatars/blocks';
import { lazy, Suspense, useState } from 'react';
import { useGymUsers } from '../data/queries';
import { autoFace, parseAvatar } from '../lib/avatars';

const AnyFace = lazy(() => import('./AnyFace'));

/**
 * A person's picture: the photo or library face they (or the front desk) chose, else a face and color
 * picked from their id, so it is the same on every screen. Pictures come with the gym's people list.
 * Decorative: the name is always written next to it. `animated` is for one large avatar, not lists.
 * `avatar`/`photoUrl` show a picture that is not saved yet (the picker's preview).
 */
export default function UserAvatar({
  id, size = 40, animated = false, slot, avatar, photoUrl,
}: { id: string; size?: number; animated?: boolean; slot?: string; avatar?: string | null; photoUrl?: string }) {
  const { data: people } = useGymUsers();
  const person = avatar !== undefined ? { avatar: avatar ?? undefined, photoUrl } : people?.find((p) => p.id === id);
  const chosen = parseAvatar(person?.avatar);
  const [broken, setBroken] = useState<string>();

  // A photo: its signed link (or, in the demo and the preview, the photo itself). A link that stopped
  // working (it expired offline) falls back to the face.
  const src = chosen?.kind === 'photo' ? person?.photoUrl ?? (chosen.path.startsWith('data:') ? chosen.path : undefined) : undefined;
  if (src && src !== broken) {
    return (
      <img
        src={src} alt="" aria-hidden="true" slot={slot} className="user-avatar user-photo"
        width={size} height={size} style={{ width: size, height: size }} onError={() => setBroken(src)}
      />
    );
  }

  const blocks = (face: string, colors: string[] | 'vivid') => (
    <BlocksAvatar
      name={id} avatar={face} colors={colors} shape="circle" size={size} slot={slot}
      className="user-avatar" motion={animated ? 'auto' : 'off'} embedStyles={animated}
    />
  );
  if (chosen?.kind === 'face') {
    if (chosen.id.startsWith('blocks/')) return blocks(chosen.id, [chosen.color]);
    return (
      <Suspense fallback={<span slot={slot} className="user-avatar" style={{ width: size, height: size, background: chosen.color }} />}>
        <AnyFace id={chosen.id} color={chosen.color} size={size} slot={slot} />
      </Suspense>
    );
  }
  return blocks(autoFace(id), 'vivid');
}
