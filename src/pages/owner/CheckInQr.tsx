import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonSpinner,
  IonTitle, IonToggle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Logo } from '../../components/Brand';
import { api } from '../../data/api';
import { useGym } from '../../data/queries';
import { formatCode, qrText } from '../../lib/checkInCode';
import { useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';
import { printer, qr, refresh } from '../../lib/icons';
import BranchPicker from '../../components/BranchPicker';
import { useBranchView } from '../../lib/branches';

/**
 * The front-desk check-in QR. Print it or show this screen at the desk; members scan it with
 * Gymo to check in. Changing the code makes old printouts and photos of it stop working.
 * Each branch has its own code, so a visit counts at the branch where it was scanned.
 *
 * The changing QR is for a phone or tablet at the desk: its code changes every 30 seconds and works
 * for a minute, so a photo sent to a friend soon stops working. The owner can turn the printed QR off.
 */
export default function CheckInQr() {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId);
  const isOwner = useIsOwner();
  const qc = useQueryClient();
  const { data: gym } = useGym();
  const view = useBranchView();
  const [chosen, setChosen] = useState<string | null>(null);
  // The branch in view, else the staff member's own, else the first one.
  const branch = view.multi ? (chosen ?? view.at ?? view.branches[0]?.id ?? null) : null;
  const { data: code } = useQuery({
    queryKey: ['checkInCode', gymId, branch],
    queryFn: () => api.getCheckInCode(gymId!, branch),
    enabled: !!gymId,
  });
  const [showLive, setShowLive] = useState(false);
  const live = useLiveCode(branch);
  const liveOnly = live.data?.liveOnly ?? false;
  const livePoster = showLive || liveOnly;
  const shown = livePoster ? live.data?.code : code;
  const svg = useQrSvg(shown ? qrText(shown) : undefined);
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();

  const rotate = () =>
    presentAlert({
      header: t('checkInQr.changeCode'),
      message: t('checkInQr.changeConfirm'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('checkInQr.change'),
          role: 'destructive',
          handler: () =>
            void run(async () => {
              const next = await api.rotateCheckInCode(gymId!, branch);
              qc.setQueryData(['checkInCode', gymId, branch], next);
              return next;
            }, { loading: 'toast.working', success: 'toast.checkInCodeChanged' }),
        },
      ],
    });

  const setLiveOnly = (on: boolean) =>
    void run(() => api.setCheckInLiveOnly(gymId!, branch, on), {
      loading: 'toast.working', success: on ? 'toast.liveOnlyOn' : 'toast.liveOnlyOff',
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('checkInQr.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div className="no-print">
          <BranchPicker all={false} value={branch} onChange={setChosen} />
        </div>
        <div className={`card checkin-poster${livePoster ? ' checkin-live' : ' print-area'}`} data-testid={livePoster ? 'live-qr' : 'printed-qr'}>
          <Logo size={32} />
          <h2>{gym?.name}</h2>
          {view.multi && branch && <p className="checkin-poster-branch">{view.nameOf(branch)}</p>}
          <p className="checkin-poster-lead">{t('checkInQr.scanToCheckIn')}</p>
          <div className="checkin-qr" role="img" aria-label={t(livePoster ? 'checkInQr.liveLabel' : 'checkInQr.qrLabel')}>
            {svg ? <span dangerouslySetInnerHTML={{ __html: svg }} /> : <IonSpinner />}
          </div>
          {shown && (
            <>
              <p className="muted" style={{ margin: '8px 0 0' }}>{t('checkInQr.orType')}</p>
              <div className="join-code" data-testid="checkin-code" style={{ fontSize: 'var(--fs-display)', letterSpacing: 4 }}>
                {formatCode(shown)}
              </div>
            </>
          )}
          {livePoster && live.data && <LiveCountdown key={live.dataUpdatedAt} seconds={live.data.secondsLeft} />}
        </div>

        <div className="ion-padding-horizontal no-print">
          <p className="muted">{t(liveOnly ? 'checkInQr.printOff' : livePoster ? 'checkInQr.liveHint' : 'checkInQr.hint')}</p>
          {!liveOnly && (
            <IonButton expand="block" fill={livePoster ? 'solid' : 'outline'} data-testid="toggle-live" onClick={() => setShowLive(!showLive)}>
              <IonIcon slot="start" icon={qr} />
              {t(livePoster ? 'checkInQr.showPrinted' : 'checkInQr.showLive')}
            </IonButton>
          )}
          {!livePoster && (
            <IonButton expand="block" onClick={() => window.print()} disabled={!svg}>
              <IonIcon slot="start" icon={printer} />
              {t('checkInQr.print')}
            </IonButton>
          )}
        </div>
        {isOwner && live.data && (
          <IonList inset className="no-print">
            <IonItem lines="none">
              <IonLabel className="ion-text-wrap" id="live-only-label">
                <h3>{t('checkInQr.liveOnly')}</h3>
                <p>{t('checkInQr.liveOnlyHint')}</p>
              </IonLabel>
              <IonToggle slot="end" checked={liveOnly} disabled={busy} aria-labelledby="live-only-label" data-testid="live-only"
                onIonChange={(e) => setLiveOnly(e.detail.checked)} />
            </IonItem>
          </IonList>
        )}
        {isOwner && (
          <div className="ion-padding-horizontal no-print">
            <IonButton expand="block" fill="outline" color="danger" disabled={busy || !code} onClick={rotate}>
              <IonIcon slot="start" icon={refresh} />
              {t('checkInQr.changeCode')}
            </IonButton>
          </div>
        )}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}

/** The changing code, asked for again the moment it runs out. */
function useLiveCode(branch: string | null) {
  const gymId = useSession((s) => s.gymId);
  return useQuery({
    queryKey: ['liveCheckIn', gymId, branch],
    queryFn: () => api.getLiveCheckIn(gymId!, branch),
    enabled: !!gymId,
    gcTime: 0,
    refetchInterval: (q) => Math.max(1, q.state.data?.secondsLeft ?? 30) * 1000 + 250,
    refetchIntervalInBackground: true,
  });
}

/** A bar that empties as the changing code runs out, with the seconds left. */
function LiveCountdown({ seconds }: { seconds: number }) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setLeft(Math.max(0, seconds - Math.floor((Date.now() - started) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [seconds]);
  return (
    <div className="live-countdown">
      <div className="live-bar" aria-hidden="true"><i style={{ width: `${(left / 30) * 100}%` }} /></div>
      <p className="muted" aria-live="off">{t('checkInQr.changesIn', { count: left })}</p>
    </div>
  );
}

/** SVG markup of a QR for `text`. The QR library loads only on this screen. */
function useQrSvg(text?: string) {
  const [svg, setSvg] = useState<{ text: string; svg: string }>();
  useEffect(() => {
    if (!text) return;
    let live = true;
    void import('qrcode')
      .then((QR) => QR.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#16171d', light: '#ffffff' } }))
      .then((out) => live && setSvg({ text, svg: out }));
    return () => {
      live = false;
    };
  }, [text]);
  return svg && svg.text === text ? svg.svg : undefined;
}
