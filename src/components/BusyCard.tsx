import { IonIcon, IonItem, IonLabel, IonList, IonNote, IonToggle } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useBusy, useGym } from '../data/queries';
import { useBranchView } from '../lib/branches';
import { busyLevel, formatHour, openHours, peakHour, quieterLater } from '../lib/busy';
import { people } from '../lib/icons';
import { useAction } from '../lib/notify';
import { useIsOwner } from '../store/session';
import BarChart from './BarChart';

/**
 * How busy the gym is now: quiet, not too busy or busy, how many came in the last 90 minutes, and the
 * usual visits per hour of today's weekday with the hour it is now picked out. On the member's Today
 * (unless the owner turned it off) and on Home, where the owner turns it on or off.
 */
export default function BusyCard({ desk }: { desk?: boolean }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { at } = useBranchView();
  const { data: busy } = useBusy(desk ? at : undefined);
  const { data: gym } = useGym();
  const isOwner = useIsOwner();
  const { run, busy: saving } = useAction();
  if (!busy) return null;
  const level = busyLevel(busy);
  const hours = openHours(busy);
  const peak = peakHour(busy);
  const later = quieterLater(busy);
  const markAt = hours.indexOf(busy.hour);

  return (
    <div className={`card busy-card${level ? ` ${level}` : ''}`} data-testid="busy-card">
      <div className="busy-head">
        <IonIcon icon={people} aria-hidden="true" />
        <div>
          <p className="card-title" style={{ margin: 0 }}>{t('busy.title')}</p>
          {level && <div className="busy-level" data-testid="busy-level">{t(`busy.levels.${level}`)}</div>}
          <div className="busy-count">{busy.now === 0 ? t('busy.nobody') : t('busy.people', { count: busy.now })}</div>
        </div>
      </div>
      {hours.length > 0 && peak !== null ? (
        <>
          <BarChart
            values={hours.map((h) => busy.hours[h])}
            names={hours.map((h) => formatHour(h, lang))}
            showTick={(i) => hours[i] % 3 === 0}
            tick={(i) => (lang === 'my' ? String(hours[i]) : formatHour(hours[i], lang).replace('\u00a0', ''))}
            describe={(i) => t('busy.describe', { from: formatHour(hours[i], lang), to: formatHour(hours[i] + 1, lang), count: busy.hours[hours[i]] })}
            hint={t('busy.tapHint')}
            title={t('busy.chartTitle')}
            nameHeader={t('busy.hour')}
            valueHeader={t('busy.visits')}
            mark={markAt >= 0 ? markAt : undefined}
            markLabel={t('busy.now')}
          />
          <p className="muted busy-note">
            {t('busy.peak', { hour: formatHour(peak, lang) })}
            {later !== null && ` ${t('busy.quieter', { hour: formatHour(later, lang) })}`}
          </p>
        </>
      ) : <p className="muted busy-note">{t('busy.noHistory')}</p>}
      {desk && isOwner && gym && (
        <IonList inset className="busy-toggle">
          <IonItem lines="none">
            <IonLabel className="ion-text-wrap" id="busy-show-label">
              {t('busy.show')}
              <IonNote className="closure-hint">{t('busy.showHint')}</IonNote>
            </IonLabel>
            <IonToggle slot="end" checked={gym.showBusy !== false} disabled={saving} aria-labelledby="busy-show-label" data-testid="busy-show"
              onIonChange={(e) => {
                const show = e.detail.checked;
                void run(() => api.setShowBusy(gym.id, show), { loading: 'toast.saving', success: show ? 'busy.shown' : 'busy.hidden' });
              }} />
          </IonItem>
        </IonList>
      )}
    </div>
  );
}
