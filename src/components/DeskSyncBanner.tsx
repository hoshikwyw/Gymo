import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMembers } from '../data/queries';
import { formatDate } from '../lib/dates';
import { clock, trash, wifiOff } from '../lib/icons';
import { toast } from '../lib/notify';
import { actionText, flushOutbox, useMyOutbox, useOnline, useOutbox, type OutboxItem } from '../lib/outbox';
import { formatClock } from '../lib/timetable';

const when = (iso: string, lang: string) => {
  const d = new Date(iso);
  return `${formatDate(iso, lang)} · ${formatClock(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, lang)}`;
};

/**
 * For the owner and front desk: says when the phone is offline, how many actions are saved on it and
 * waiting to be sent, and which ones the server refused. Tapping it lists them.
 */
export default function DeskSyncBanner() {
  const { t } = useTranslation();
  const online = useOnline();
  const items = useMyOutbox();
  const [open, setOpen] = useState(false);
  const waiting = items.filter((i) => !i.failed).length;
  const failed = items.filter((i) => i.failed).length;
  // The list stays while it is open, so removing the last one shows "Everything is sent" instead of closing.
  if (online && items.length === 0 && !open) return null;

  return (
    <>
      {(!online || items.length > 0) && (
        <div className={`desk-sync ${failed ? 'failed' : online ? 'sending' : 'offline'}`} role="status" aria-live="polite">
          <IonIcon icon={online ? clock : wifiOff} aria-hidden="true" />
          <div className="desk-sync-text">
            {failed > 0 ? <strong>{t('offline.failedCount', { count: failed })}</strong>
              : waiting > 0 ? <strong>{t('offline.waitingCount', { count: waiting })}</strong>
                : <strong>{t('offline.title')}</strong>}
            <span>{failed > 0 ? t('offline.failedHint') : online ? t('offline.sending') : waiting > 0 ? t('offline.whenBack') : t('offline.hint')}</span>
          </div>
          {items.length > 0 && <IonButton size="small" fill="clear" onClick={() => setOpen(true)}>{t('offline.see')}</IonButton>}
        </div>
      )}
      <OutboxModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

function OutboxModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const online = useOnline();
  const items = useMyOutbox();
  const remove = useOutbox((s) => s.remove);
  const { data: members = [] } = useMembers();
  const [presentAlert] = useIonAlert();
  const [sending, setSending] = useState(false);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '—';
  // "Su Myat · " before a member's action; a shop sale has no member.
  const who = (i: OutboxItem) => (i.action.memberId ? `${nameOf(i.action.memberId)} · ` : '');

  const sendNow = async () => {
    setSending(true);
    const { sent, failed, joined } = await flushOutbox();
    setSending(false);
    if (joined) return;
    if (sent) { toast.success(t('offline.sent', { count: sent })); void qc.invalidateQueries(); }
    if (failed) toast.warning(t('offline.someFailed', { count: failed }));
    if (!sent && !failed) toast.info(t('offline.stillOffline'));
  };

  const askRemove = (item: OutboxItem) =>
    presentAlert({
      header: t('offline.removeTitle'),
      message: t(item.failed ? 'offline.removeFailedAsk' : 'offline.removeAsk', { what: `${who(item)}${actionText(item)}` }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('offline.remove'), role: 'destructive', handler: () => { remove(item.id); toast.info(t('offline.removed')); } },
      ],
    });

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('offline.listTitle')}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <p className="muted pad">{t('offline.listHint')}</p>
        {items.length === 0 ? (
          <div className="empty">{t('offline.allSent')}</div>
        ) : (
          <IonList inset className="outbox-list">
            {items.map((i) => (
              <IonItem key={i.id} className={i.failed ? 'failed' : ''}>
                <IonLabel className="ion-text-wrap">
                  <h3>{who(i)}{actionText(i)}</h3>
                  <p>{when(i.at, lang)}</p>
                  {i.failed ? <p className="outbox-reason">{t(i.failed)}</p> : <p className="outbox-waiting">{t('offline.waiting')}</p>}
                </IonLabel>
                <IonButton slot="end" fill="clear" color="medium" aria-label={t('offline.remove')} onClick={() => askRemove(i)}>
                  <IonIcon slot="icon-only" icon={trash} />
                </IonButton>
              </IonItem>
            ))}
          </IonList>
        )}
        {items.some((i) => !i.failed) && (
          <div className="pad">
            <IonButton expand="block" disabled={!online || sending} onClick={() => void sendNow()}>
              {t(online ? 'offline.sendNow' : 'offline.offlineNow')}
            </IonButton>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
