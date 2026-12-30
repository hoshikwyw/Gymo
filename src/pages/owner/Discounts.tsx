import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DiscountModal } from '../../components/Discounts';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { api } from '../../data/api';
import { useDiscountStats, useDiscounts } from '../../data/queries';
import type { Discount } from '../../data/types';
import { formatDay, formatMMK } from '../../lib/dates';
import { endedDiscounts, offWords, runningDiscounts, upcomingDiscounts } from '../../lib/discounts';
import { add, tag } from '../../lib/icons';
import { useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';

/**
 * Discounts on memberships: running, coming up and ended. The owner makes, changes and stops them and
 * sees how often each was used and what it gave; the front desk sees them (and the codes).
 */
export default function DiscountsPage() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useDiscounts();
  const isOwner = useIsOwner();
  const { data: stats = [] } = useDiscountStats(isOwner);
  const userId = useSession((s) => s.userId) ?? '';
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const [editing, setEditing] = useState<Discount | 'new'>();
  const list = query.data ?? [];
  const sections = [
    { key: 'running', items: runningDiscounts(list), tone: 'orange' },
    { key: 'upcoming', items: upcomingDiscounts(list), tone: 'blue' },
    { key: 'ended', items: endedDiscounts(list), tone: 'gray' },
  ] as const;

  const stop = (d: Discount, used: number) => void presentAlert({
    header: t('discounts.stopTitle'), message: t(used > 0 ? 'discounts.stopHint' : 'discounts.deleteHint'),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('discounts.stop'), role: 'destructive',
        handler: () => void run(() => api.stopDiscount(d.id, userId), { loading: 'toast.saving', success: (r) => t(r === 'deleted' ? 'discounts.deleted' : 'discounts.stopped') }),
      },
    ],
  });

  const row = (d: Discount, ended: boolean, tone: 'orange' | 'blue' | 'gray') => {
    const s = stats.find((x) => x.discountId === d.id);
    const uses = s?.uses ?? 0;
    const usage = !isOwner ? null
      : uses === 0 ? t('discounts.notUsed')
      : `${d.maxUses ? t('discounts.usesOf', { count: uses, max: d.maxUses }) : t('discounts.uses', { count: uses })} · ${t('discounts.given', { amount: formatMMK(s?.given ?? 0) })}`;
    return (
      <IonItem key={d.id} button={isOwner && !ended} detail={isOwner && !ended} onClick={() => isOwner && !ended && setEditing(d)} data-testid="discount-row">
        <IconTile slot="start" icon={tag} tone={tone} />
        <IonLabel className="ion-text-wrap">
          <h3>{d.name} · {offWords(d, t)}</h3>
          <p>{formatDay(d.starts, lang)} – {formatDay(d.ends, lang)} · {d.code ? t('discounts.codeIs', { code: d.code }) : t('discounts.forEveryone')}
            {d.stoppedAt ? ` · ${t('discounts.stoppedNote')}` : ''}</p>
          {usage && <p className="muted">{usage}</p>}
        </IonLabel>
        {isOwner && !ended && (
          <IonButton slot="end" fill="clear" color="medium" onClick={(e) => { e.stopPropagation(); stop(d, uses); }} data-testid="discount-stop">
            {t('discounts.stop')}
          </IonButton>
        )}
      </IonItem>
    );
  };

  const shown = sections.filter((s) => s.items.length > 0);
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('discounts.title')}</IonTitle>
          {isOwner && (
            <IonButtons slot="end">
              <IonButton onClick={() => setEditing('new')} aria-label={t('discounts.addTitle')} data-testid="discount-add">
                <IonIcon slot="icon-only" icon={add} />
              </IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : shown.length === 0 ? (
          <EmptyState pose="coach">{t(isOwner ? 'discounts.none' : 'discounts.noneDesk')}</EmptyState>
        ) : shown.map((s) => (
          <div key={s.key}>
            <h2 className="section-title">{t(`discounts.${s.key}`)}</h2>
            <IonList inset>{s.items.map((d) => row(d, s.key === 'ended', s.tone))}</IonList>
          </div>
        ))}
        {isOwner && (
          <div className="pad">
            <IonButton expand="block" onClick={() => setEditing('new')}>
              <IonIcon slot="start" icon={add} aria-hidden="true" />{t('discounts.addTitle')}
            </IonButton>
          </div>
        )}
        <DiscountModal isOpen={!!editing} discount={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />
      </IonContent>
    </IonPage>
  );
}
