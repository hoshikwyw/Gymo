import Avatar from '@winkfold/avatars';

/**
 * A face from any style of the avatar library. Loaded only when someone picked a face outside the
 * default style (or opens the picker), so the app does not carry every drawing up front.
 */
export default function AnyFace({ id, color, size, slot }: { id: string; color: string; size: number; slot?: string }) {
  return <Avatar avatar={id} colors={[color]} shape="circle" size={size} slot={slot} className="user-avatar" motion="off" embedStyles="inline" />;
}
