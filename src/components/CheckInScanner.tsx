import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseCheckInCode } from '../lib/checkInCode';
import { toast } from '../lib/notify';
import { createQrReader, openBackCamera, type CameraProblem } from '../lib/qrScan';
import { Mascot } from './Mascot';
import { cameraOff, keypad, turnstile } from '../lib/icons';

/** How often a camera frame is checked for a QR. Fast enough to feel instant, light on cheap phones. */
const SCAN_EVERY_MS = 250;

type Props = {
  isOpen: boolean;
  onClose: () => void;
  /** Checks in with the code. Resolves true when done; false keeps the scanner open to try again. */
  onCode: (code: string) => Promise<boolean>;
  /** The modal's title; "Check in" when left out. Staff use the same QR to clock in. */
  title?: string;
};

/** Scan the front-desk QR to check in, or type the code printed under it. */
export default function CheckInScanner({ isOpen, onClose, onCode, title }: Props) {
  const { t } = useTranslation();
  const [typing, setTyping] = useState(false);
  // Why the camera could not be used; shown above the code form.
  const [problem, setProblem] = useState<CameraProblem>();
  const [typed, setTyped] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (code: string) => {
    setSubmitting(true);
    const done = await onCode(code);
    setSubmitting(false);
    if (done) onClose();
    return done;
  };

  const submitTyped = () => {
    const code = parseCheckInCode(typed);
    if (!code) {
      toast.warning(t('errors.wrongCheckInCode'));
      return;
    }
    void submit(code);
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={() => { onClose(); setTyping(false); setTyped(''); setProblem(undefined); }}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{title ?? t('scan.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {isOpen && !typing && <Camera paused={submitting} onCode={submit} onProblem={(p) => { setProblem(p); setTyping(true); }} />}

        {typing && <Mascot pose="checkin" height={140} />}
        {typing ? (
          <form className="card" style={{ margin: '12px 0' }} onSubmit={(e) => { e.preventDefault(); submitTyped(); }}>
            {problem && (
              <p className="scan-problem" role="alert">
                <IonIcon icon={cameraOff} aria-hidden="true" />
                {t(problem === 'denied' ? 'scan.denied' : 'scan.unavailable')}
              </p>
            )}
            <p style={{ marginTop: 0 }}>{t('scan.typeHint')}</p>
            <IonInput
              className="code-input"
              label={t('scan.code')}
              labelPlacement="stacked"
              fill="outline"
              value={typed}
              maxlength={10}
              autocapitalize="characters"
              spellcheck={false}
              enterkeyhint="go"
              placeholder="ABCD 2345"
              onIonInput={(e) => setTyped(String(e.detail.value ?? ''))}
            />
            <IonButton expand="block" type="submit" className="ion-margin-top" disabled={submitting}>
              <IonIcon slot="start" icon={turnstile} />
              {t('today.checkIn')}
            </IonButton>
          </form>
        ) : (
          <IonButton expand="block" fill="clear" onClick={() => setTyping(true)}>
            <IonIcon slot="start" icon={keypad} />
            {t('scan.typeInstead')}
          </IonButton>
        )}
      </IonContent>
    </IonModal>
  );
}

function Camera({ paused, onCode, onProblem }: {
  paused: boolean;
  onCode: (code: string) => Promise<boolean>;
  onProblem: (p: CameraProblem) => void;
}) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [starting, setStarting] = useState(true);
  // Read inside the scan loop without restarting the camera.
  const pausedRef = useRef(paused);
  const handlers = useRef({ onCode, onProblem });
  useEffect(() => {
    pausedRef.current = paused;
    handlers.current = { onCode, onProblem };
  });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastWarning = 0;
    let refused = { code: '', at: 0 };

    void (async () => {
      const [cam, readQr] = await Promise.all([openBackCamera(), createQrReader()]);
      if (stopped) {
        if (typeof cam !== 'string') cam.getTracks().forEach((tr) => tr.stop());
        return;
      }
      if (typeof cam === 'string') {
        handlers.current.onProblem(cam);
        return;
      }
      stream = cam;
      const v = video.current!;
      v.srcObject = cam;
      await v.play().catch(() => undefined);
      setStarting(false);

      const tick = async () => {
        if (stopped) return;
        if (!pausedRef.current && v.readyState >= 2) {
          const text = await readQr(v).catch(() => null);
          if (text && !stopped) {
            const code = parseCheckInCode(text);
            if (code) {
              // A refused code (an old printout, say) stays in view: wait before trying it again.
              if (code !== refused.code || Date.now() - refused.at > 3000) {
                pausedRef.current = true;
                if (!(await handlers.current.onCode(code))) refused = { code, at: Date.now() };
              }
            } else if (Date.now() - lastWarning > 3000) {
              lastWarning = Date.now();
              toast.warning(t('scan.notGymo'));
            }
          }
        }
        timer = setTimeout(() => void tick(), SCAN_EVERY_MS);
      };
      void tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [t]);

  return (
    <>
      <div className="scan-view">
        <video ref={video} playsInline muted autoPlay aria-hidden="true" />
        <div className="scan-frame" aria-hidden="true" />
        {(starting || paused) && <IonSpinner className="scan-spinner" />}
      </div>
      <p className="scan-hint">{t('scan.hint')}</p>
    </>
  );
}
