import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonSpinner, IonTitle, IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { printOutline, refreshOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Wordmark } from '../../components/Brand';
import { api } from '../../data/api';
import { useGym } from '../../data/queries';
import { formatCode, qrText } from '../../lib/checkInCode';
import { useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';

/**
 * The front-desk check-in QR. Print it or show this screen at the desk; members scan it with
 * Gymo to check in. Changing the code makes old printouts and photos of it stop working.
 */
export default function CheckInQr() {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId);
  const isOwner = useIsOwner();
  const qc = useQueryClient();
  const { data: gym } = useGym();
  const { data: code } = useQuery({
    queryKey: ['checkInCode', gymId],
    queryFn: () => api.getCheckInCode(gymId!),
    enabled: !!gymId,
  });
  const svg = useQrSvg(code ? qrText(code) : undefined);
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
              const next = await api.rotateCheckInCode(gymId!);
              qc.setQueryData(['checkInCode', gymId], next);
              return next;
            }, { loading: 'toast.working', success: 'toast.checkInCodeChanged' }),
        },
      ],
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
        <div className="card print-area checkin-poster">
          <Wordmark size={32} />
          <h2>{gym?.name}</h2>
          <p className="checkin-poster-lead">{t('checkInQr.scanToCheckIn')}</p>
          <div className="checkin-qr" role="img" aria-label={t('checkInQr.qrLabel')}>
            {svg ? <span dangerouslySetInnerHTML={{ __html: svg }} /> : <IonSpinner />}
          </div>
          {code && (
            <>
              <p className="muted" style={{ margin: '8px 0 0' }}>{t('checkInQr.orType')}</p>
              <div className="join-code" style={{ fontSize: 'var(--fs-display)', letterSpacing: 4 }}>{formatCode(code)}</div>
            </>
          )}
        </div>

        <div className="ion-padding-horizontal no-print">
          <p className="muted">{t('checkInQr.hint')}</p>
          <IonButton expand="block" onClick={() => window.print()} disabled={!svg}>
            <IonIcon slot="start" icon={printOutline} />
            {t('checkInQr.print')}
          </IonButton>
          {isOwner && (
            <IonButton expand="block" fill="outline" color="danger" disabled={busy || !code} onClick={rotate}>
              <IonIcon slot="start" icon={refreshOutline} />
              {t('checkInQr.changeCode')}
            </IonButton>
          )}
        </div>
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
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
