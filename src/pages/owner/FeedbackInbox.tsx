import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonLabel, IonPage, IonRefresher, IonRefresherContent, IonSegment,
  IonSegmentButton, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FeedbackCard, Stars } from '../../components/Feedback';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { api } from '../../data/api';
import { useGymFeedback } from '../../data/queries';
import type { Feedback } from '../../data/types';
import { ratingSummary, unanswered } from '../../lib/feedback';
import { useAction } from '../../lib/notify';
import { useSession } from '../../store/session';

/**
 * The owner's feedback from members: the average rating of the last 90 days, then what is not
 * answered yet (or everything). Reply to each; the member is told.
 */
export default function FeedbackInbox() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useGymFeedback();
  const userId = useSession((s) => s.userId) ?? '';
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const list = query.data ?? [];
  const open = unanswered(list);
  const [show, setShow] = useState<'open' | 'all'>('open');
  const shown = show === 'open' ? open : list;
  const summary = ratingSummary(list);
  const most = Math.max(1, ...summary.counts);

  const reply = (f: Feedback) => void presentAlert({
    header: t(f.reply ? 'feedback.changeReply' : 'feedback.replyTitle'),
    inputs: [{ name: 'reply', type: 'textarea', placeholder: t('feedback.replyPlaceholder'), value: f.reply ?? '', attributes: { maxlength: 500 } }],
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('common.save'),
        handler: (v: { reply: string }) => {
          if (!v.reply?.trim()) return false;
          void run(() => api.replyFeedback(f.id, v.reply, userId), { loading: 'toast.saving', success: 'feedback.replied' });
          return true;
        },
      },
    ],
  });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('feedback.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : list.length === 0 ? (
          <EmptyState pose="coach">{t('feedback.none')}</EmptyState>
        ) : (
          <>
            <div className="card feedback-summary" data-testid="feedback-summary">
              <p className="card-title" style={{ margin: 0 }}>{t('feedback.summary')}</p>
              {summary.average === null ? <p className="muted">{t('feedback.noRatings')}</p> : (
                <div className="feedback-average">
                  <div>
                    <div className="feedback-average-value">{summary.average.toFixed(1)}</div>
                    <Stars value={Math.round(summary.average)} />
                    <div className="muted">{t('feedback.average', { count: summary.count })}</div>
                  </div>
                  <div className="feedback-bars" aria-hidden="true">
                    {[5, 4, 3, 2, 1].map((s) => (
                      <div key={s} className="feedback-bar">
                        <span>{s}</span>
                        <div className="feedback-bar-track"><div style={{ width: `${(summary.counts[s - 1] / most) * 100}%` }} /></div>
                        <span className="muted">{summary.counts[s - 1]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="pad">
              <IonSegment value={show} onIonChange={(e) => setShow(e.detail.value as 'open' | 'all')}>
                <IonSegmentButton value="open"><IonLabel>{t('feedback.open')} ({open.length})</IonLabel></IonSegmentButton>
                <IonSegmentButton value="all"><IonLabel>{t('feedback.all')} ({list.length})</IonLabel></IonSegmentButton>
              </IonSegment>
            </div>
            <div className="pad">
              {shown.length === 0 ? <p className="muted" style={{ textAlign: 'center' }}>{t('feedback.allAnswered')}</p>
                : shown.map((f) => (
                  <FeedbackCard key={f.id} item={f} owner>
                    <IonButton size="small" fill={f.reply ? 'clear' : 'solid'} onClick={() => reply(f)} data-testid="feedback-reply">
                      {t(f.reply ? 'feedback.changeReply' : 'feedback.replyTitle')}
                    </IonButton>
                  </FeedbackCard>
                ))}
            </div>
          </>
        )}
      </IonContent>
    </IonPage>
  );
}
