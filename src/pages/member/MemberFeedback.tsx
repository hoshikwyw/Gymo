import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonNote, IonPage, IonTextarea,
  IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChipButton from '../../components/ChipButton';
import { FeedbackCard, StarPicker } from '../../components/Feedback';
import { api } from '../../data/api';
import { useMyFeedback } from '../../data/queries';
import type { FeedbackKind } from '../../data/types';
import { FEEDBACK_KINDS } from '../../lib/feedback';
import { useAction } from '../../lib/notify';
import { useSession } from '../../store/session';

/** A member rates the gym and sends a suggestion, complaint or praise, and sees the owner's answers. */
export default function MemberFeedback() {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const userId = useSession((s) => s.userId) ?? '';
  const { data: mine = [] } = useMyFeedback();
  const [kind, setKind] = useState<FeedbackKind>('suggestion');
  const [rating, setRating] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const ready = rating !== null || text.trim().length > 0;

  const send = async () => {
    const done = await run(() => api.sendFeedback({ kind, rating, text, anonymous }, userId), { loading: 'toast.saving', success: 'feedback.sent' });
    if (done) { setRating(null); setText(''); setAnonymous(false); setKind('suggestion'); }
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/member/me" text={t('tabs.me')} /></IonButtons>
          <IonTitle>{t('feedback.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        <div className="stack feedback-form">
          <p className="muted" style={{ margin: 0 }}>{t('feedback.intro')}</p>
          <div className="chips" role="radiogroup" aria-label={t('feedback.title')}>
            {FEEDBACK_KINDS.map((k) => (
              <ChipButton key={k} selected={kind === k} onClick={() => setKind(k)}>{t(`feedback.kinds.${k}`)}</ChipButton>
            ))}
          </div>
          <div>
            <div className="field-label">{t('feedback.rating')}</div>
            <StarPicker value={rating} onChange={setRating} />
          </div>
          <IonTextarea label={t('feedback.text')} labelPlacement="stacked" fill="outline" autoGrow rows={3} maxlength={500} counter
            placeholder={t('feedback.placeholder')} value={text} data-testid="feedback-text" onIonInput={(e) => setText(String(e.detail.value ?? ''))} />
          <IonList inset className="feedback-anon">
            <IonItem lines="none">
              <IonLabel className="ion-text-wrap" id="feedback-anon-label">
                {t('feedback.anonymous')}
                <IonNote className="closure-hint">{t('feedback.anonymousHint')}</IonNote>
              </IonLabel>
              <IonToggle slot="end" checked={anonymous} onIonChange={(e) => setAnonymous(e.detail.checked)} aria-labelledby="feedback-anon-label"
                data-testid="feedback-anonymous" />
            </IonItem>
          </IonList>
          <IonButton expand="block" disabled={!ready || busy} onClick={() => void send()} data-testid="feedback-send">{t('feedback.send')}</IonButton>
          {!ready && <p className="muted" style={{ margin: 0, textAlign: 'center' }}>{t('feedback.needSomething')}</p>}
        </div>

        {mine.length > 0 && (
          <>
            <h2 className="section-title">{t('feedback.mine')}</h2>
            {mine.map((f) => <FeedbackCard key={f.id} item={f} />)}
          </>
        )}
      </IonContent>
    </IonPage>
  );
}
