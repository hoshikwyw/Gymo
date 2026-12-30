import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BranchPicker from '../../components/BranchPicker';
import { LeadModal, LeadSheet } from '../../components/Leads';
import { GuestOfLine } from '../../components/Guests';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile, type Tone } from '../../components/Tiles';
import { useLeads } from '../../data/queries';
import type { Lead } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { todayKey } from '../../lib/dates';
import { add, call, check, cross, person } from '../../lib/icons';
import { closedLeads, dueLeads, laterLeads, leadMonth, leadWhen } from '../../lib/leads';
import { AddMemberModal } from './Members';

/** How many closed leads show: the latest. */
const CLOSED_SHOWN = 20;

/**
 * People who asked about the gym: who to call today, who is waiting, and who joined or said no, with
 * this month's numbers. Tap one to call, mark called, add them as a member or mark not interested.
 */
export default function Leads() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const query = useLeads();
  const view = useBranchView();
  const [openId, setOpenId] = useState<string>();
  const [editing, setEditing] = useState<{ lead?: Lead }>();
  const [joining, setJoining] = useState<Lead>();
  const list = (query.data ?? []).filter(view.inView);
  const due = dueLeads(list);
  const later = laterLeads(list);
  const closed = closedLeads(list);
  const month = leadMonth(list, todayKey().slice(0, 7));
  // The sheet follows the data: after a change it shows the lead as it is now.
  const open = list.find((l) => l.id === openId);

  const row = (l: Lead) => {
    const [icon, tone]: [string, Tone] = l.status === 'joined' ? [check, 'green'] : l.status === 'lost' ? [cross, 'gray']
      : due.includes(l) ? [call, 'orange'] : [person, 'blue'];
    return (
      <IonItem key={l.id} button detail onClick={() => setOpenId(l.id)} className="lead-row" data-testid="lead-row">
        <IconTile slot="start" icon={icon} tone={tone} />
        <IonLabel className="ion-text-wrap">
          <h3>{l.name}</h3>
          <p>{t(`leads.sources.${l.source}`)} · {leadWhen(l, lang)}</p>
          {l.note && <p className="muted">{l.note}</p>}
          <GuestOfLine memberId={l.guestOf} />
        </IonLabel>
      </IonItem>
    );
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('leads.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => setEditing({})} aria-label={t('leads.addTitle')} data-testid="lead-add">
              <IonIcon slot="icon-only" icon={add} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : list.length === 0 ? (
          <EmptyState pose="coach">{t('leads.none')}</EmptyState>
        ) : (
          <>
            <div className="card lead-month" data-testid="lead-month">
              <h3>{t('leads.month')}</h3>
              <p className="lead-month-line">
                {month.asked ? t('leads.monthLine', { asked: month.asked, joined: month.joined, rate: month.rate }) : t('leads.monthNone')}
              </p>
              {month.bySource.map((s) => (
                <div key={s.source} className="lead-source">
                  <span>{t(`leads.sources.${s.source}`)}</span>
                  <span className="muted">{t('leads.sourceLine', { asked: s.asked, joined: s.joined })}</span>
                </div>
              ))}
            </div>
            {due.length > 0 && (
              <>
                <h2 className="section-title">{t('leads.due')}</h2>
                <IonList inset>{due.map(row)}</IonList>
              </>
            )}
            {later.length > 0 && (
              <>
                <h2 className="section-title">{t('leads.later')}</h2>
                <IonList inset>{later.map(row)}</IonList>
              </>
            )}
            {closed.length > 0 && (
              <>
                <h2 className="section-title">{t('leads.closed')}</h2>
                <IonList inset>{closed.slice(0, CLOSED_SHOWN).map(row)}</IonList>
              </>
            )}
          </>
        )}
        <div className="pad">
          <IonButton expand="block" onClick={() => setEditing({})}>
            <IonIcon slot="start" icon={add} aria-hidden="true" />{t('leads.addTitle')}
          </IonButton>
        </div>
        <LeadSheet lead={open} onClose={() => setOpenId(undefined)}
          onEdit={(lead) => { setOpenId(undefined); setEditing({ lead }); }}
          onAddMember={(lead) => { setOpenId(undefined); setJoining(lead); }}
          onOpenMember={(id) => { setOpenId(undefined); navigate(`/owner/members/${id}`); }} />
        <LeadModal lead={editing?.lead} isOpen={!!editing} onClose={() => setEditing(undefined)} />
        <AddMemberModal key={joining?.id ?? 'none'} isOpen={!!joining} onClose={() => setJoining(undefined)}
          initial={joining && { name: joining.name, phone: joining.phone }} />
      </IonContent>
    </IonPage>
  );
}
