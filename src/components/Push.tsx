import { IonButton, IonIcon, IonItem, IonToggle, useIonRouter } from '@ionic/react';
import { PushNotifications } from '@capacitor/push-notifications';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconTile } from './Tiles';
import i18n from '../i18n';
import { bell } from '../lib/icons';
import { toast } from '../lib/notify';
import { forgetPushDevice, pushSupported, turnOnPush, type PushResult } from '../lib/push';
import { useSession } from '../store/session';

const safePath = (path: unknown) => (typeof path === 'string' && path.startsWith('/') ? path : null);

/**
 * Keeps this phone registered while notifications are on (a new token, another language or another
 * person), opens the right screen when a notification is tapped, and shows notifications that arrive
 * while Gymo is open as a toast. Lives inside the router.
 */
export function PushBridge() {
  const { t } = useTranslation();
  const router = useIonRouter();
  const role = useSession((s) => s.role);
  const lang = useSession((s) => s.lang);
  const push = useSession((s) => s.push);

  useEffect(() => {
    if (pushSupported && role && push) void turnOnPush({ ask: false });
  }, [role, lang, push]);

  useEffect(() => {
    if (!pushSupported) return;
    const tapped = PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const path = safePath(notification.data?.path);
      if (path) router.push(path);
    });
    const received = PushNotifications.addListener('pushNotificationReceived', (n) => {
      const path = safePath(n.data?.path);
      toast.info(n.title ?? 'Gymo', {
        description: n.body,
        duration: 6000,
        action: path ? { label: t('push.open'), onClick: () => router.push(path) } : undefined,
      });
    });
    return () => {
      void tapped.then((h) => h.remove());
      void received.then((h) => h.remove());
    };
  }, [router, t]);
  return null;
}

/** Shows the toast for a try at turning notifications on, and returns whether they are on. */
function report(result: PushResult) {
  if (result === 'on') toast.success(i18n.t('push.on'));
  else if (result === 'denied') toast.warning(i18n.t('push.denied'), { duration: 8000 });
  else toast.error(i18n.t('push.failed'), { duration: 6000 });
  return result === 'on';
}

/** A card on Home asking once whether to turn notifications on, with what they are for. */
export function PushPrompt({ who }: { who: 'member' | 'desk' }) {
  const { t } = useTranslation();
  const push = useSession((s) => s.push);
  const setPush = useSession((s) => s.setPush);
  const [busy, setBusy] = useState(false);
  if (!pushSupported || push !== null) return null;

  const turnOn = async () => {
    setBusy(true);
    const result = await turnOnPush();
    setBusy(false);
    // Blocked in the phone's settings counts as an answer; a failed try asks again next time.
    if (result !== 'failed') setPush(result === 'on');
    report(result);
  };

  return (
    <div className="card push-prompt">
      <div className="row">
        <IonIcon icon={bell} aria-hidden="true" />
        <p className="card-title">{t('push.promptTitle')}</p>
      </div>
      <p>{t(who === 'member' ? 'push.promptMember' : 'push.promptDesk')}</p>
      <div className="row push-prompt-buttons">
        <IonButton fill="clear" color="medium" disabled={busy} onClick={() => setPush(false)}>{t('push.notNow')}</IonButton>
        <IonButton disabled={busy} onClick={() => void turnOn()}>{t('push.turnOn')}</IonButton>
      </div>
    </div>
  );
}

/** The switch in Settings. */
export function PushToggle() {
  const { t } = useTranslation();
  const push = useSession((s) => s.push);
  const setPush = useSession((s) => s.setPush);
  const [busy, setBusy] = useState(false);
  if (!pushSupported) return null;

  const change = async (next: boolean) => {
    if (next === Boolean(push)) return;
    setBusy(true);
    if (next) {
      setPush(report(await turnOnPush()));
    } else {
      await forgetPushDevice();
      setPush(false);
      toast.success(t('push.off'));
    }
    setBusy(false);
  };

  return (
    <IonItem>
      <IconTile slot="start" icon={bell} tone="orange" />
      <IonToggle className="push-toggle" checked={Boolean(push)} disabled={busy} justify="space-between"
        onIonChange={(e) => {
          const toggle = e.target;
          // When turning on fails, the switch goes back to off.
          void change(e.detail.checked).then(() => { toggle.checked = Boolean(useSession.getState().push); });
        }}>
        <h3>{t('push.title')}</h3>
        <p>{t('push.hint')}</p>
      </IonToggle>
    </IonItem>
  );
}
