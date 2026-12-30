import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import type { Lead, LeadSource } from '../data/types';
import { useBranchView } from '../lib/branches';
import { timeAgo, todayKey } from '../lib/dates';
import { FOLLOW_UP_DAYS, LEAD_SOURCES, dayFromToday, isOpen, leadWhen } from '../lib/leads';
import { check, cross, person, trash, undo } from '../lib/icons';
import { useAction } from '../lib/notify';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';
import { GuestOfLine } from './Guests';
import ContactButtons from './ContactButtons';

/** Tomorrow / in 3 days / in a week / no day: picks the next day to call. */
function FollowUpChips({ value, onChange }: { value?: string | null; onChange: (day: string | null) => void }) {
  const { t } = useTranslation();
  return (
    <div className="chips" role="radiogroup" aria-label={t('leads.followUp')}>
      {FOLLOW_UP_DAYS.map((n) => (
        <ChipButton key={n} selected={value === dayFromToday(n)} onClick={() => onChange(dayFromToday(n))}>
          {n === 1 ? t('leads.tomorrow') : n === 7 ? t('leads.inWeek') : t('leads.inDays', { count: n })}
        </ChipButton>
      ))}
      <ChipButton selected={value === null} onClick={() => onChange(null)}>{t('leads.noDay')}</ChipButton>
    </div>
  );
}

/** The owner or desk adds someone who asked about the gym, or changes them. */
export function LeadModal({ lead, isOpen: open, onClose }: { lead?: Lead; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const gymId = useSession((s) => s.gymId) ?? '';
  const userId = useSession((s) => s.userId) ?? '';
  const { at } = useBranchView();
  const fresh = () => ({
    name: lead?.name ?? '', phone: lead?.phone ?? '', source: lead?.source ?? 'walkin' as LeadSource, note: lead?.note ?? '',
    followUp: lead ? lead.followUp : dayFromToday(1),
  });
  const [form, setForm] = useState(fresh);
  const [tried, setTried] = useState(false);
  const nameError = tried && !form.name.trim() ? t('errors.fieldRequired') : undefined;

  const save = async () => {
    setTried(true);
    if (!form.name.trim()) return;
    const done = await run(() => api.saveLead(gymId, { id: lead?.id, ...form, branchId: lead ? undefined : at }, userId), {
      loading: 'toast.saving', success: 'leads.saved',
    });
    if (done) onClose();
  };

  return (
    <IonModal isOpen={open} onWillPresent={() => { setForm(fresh()); setTried(false); }} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(lead ? 'leads.editTitle' : 'leads.addTitle')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={() => void save()} data-testid="lead-save">{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack lead-form">
          <IonInput label={t('leads.name')} labelPlacement="stacked" fill="outline" maxlength={80} value={form.name}
            className={nameError ? 'ion-invalid ion-touched' : undefined} errorText={nameError} data-testid="lead-name"
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })} />
          <IonInput label={t('leads.phone')} labelPlacement="stacked" fill="outline" type="tel" inputmode="tel" maxlength={30}
            value={form.phone} data-testid="lead-phone" onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })} />
          <div>
            <div className="field-label">{t('leads.source')}</div>
            <div className="chips" role="radiogroup" aria-label={t('leads.source')}>
              {LEAD_SOURCES.map((s) => (
                <ChipButton key={s} selected={form.source === s} onClick={() => setForm({ ...form, source: s })}>{t(`leads.sources.${s}`)}</ChipButton>
              ))}
            </div>
          </div>
          <IonInput label={t('leads.note')} labelPlacement="stacked" fill="outline" maxlength={200} counter value={form.note}
            placeholder={t('leads.notePlaceholder')} onIonInput={(e) => setForm({ ...form, note: String(e.detail.value ?? '') })} />
          <div>
            <div className="field-label">{t('leads.followUp')}</div>
            <FollowUpChips value={form.followUp} onChange={(followUp) => setForm({ ...form, followUp })} />
            <IonInput label={t('leads.pickDay')} labelPlacement="stacked" fill="outline" type="date" className="lead-day"
              min={todayKey()} value={form.followUp ?? ''} onIonInput={(e) => setForm({ ...form, followUp: String(e.detail.value ?? '') || null })} />
          </div>
        </div>
      </IonContent>
    </IonModal>
  );
}

/**
 * A lead: call or Viber them, then mark called (with the next day), add them as a member or mark not
 * interested. Joined leads open the member's page.
 */
export function LeadSheet({ lead, onClose, onEdit, onAddMember, onOpenMember }: {
  lead?: Lead; onClose: () => void; onEdit: (l: Lead) => void; onAddMember: (l: Lead) => void; onOpenMember: (memberId: string) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const userId = useSession((s) => s.userId) ?? '';
  const [calling, setCalling] = useState(false);

  const setStatus = (status: 'new' | 'contacted' | 'lost', followUp: string | null, success: string) => lead && run(
    () => api.setLeadStatus(lead.id, status, followUp, userId), { loading: 'toast.saving', success },
  ).then((done) => { if (done) setCalling(false); });

  const remove = () => lead && presentAlert({
    header: t('leads.removeTitle'),
    message: t('leads.removeHint'),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('leads.removeYes'), role: 'destructive',
        handler: () => void run(() => api.removeLead(lead.id, userId), { loading: 'toast.saving', success: 'leads.removed' }).then((d) => d && onClose()),
      },
    ],
  });

  return (
    <IonModal isOpen={!!lead} onDidDismiss={() => { setCalling(false); onClose(); }} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{lead?.name}</IonTitle>
          {lead && lead.status !== 'joined' && (
            <IonButtons slot="end"><IonButton onClick={() => onEdit(lead)}>{t('common.edit')}</IonButton></IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {lead && (
          <div className="stack lead-sheet" data-testid="lead-sheet">
            <div className={`lead-status ${lead.status}`}>
              <strong>{leadWhen(lead, lang)}</strong>
              <p>{t(`leads.sources.${lead.source}`)} · {t('leads.asked', { when: timeAgo(lead.createdAt) })}</p>
              {lead.note && <p>{lead.note}</p>}
              <GuestOfLine memberId={lead.guestOf} />
            </div>
            {lead.phone && <ContactButtons phone={lead.phone} size="default" />}

            {isOpen(lead) && !calling && (
              <>
                <IonButton expand="block" disabled={busy} onClick={() => setCalling(true)} data-testid="lead-called">
                  <IonIcon slot="start" icon={check} aria-hidden="true" />{t('leads.called')}
                </IonButton>
                <IonButton expand="block" fill="outline" disabled={busy} onClick={() => onAddMember(lead)} data-testid="lead-add-member">
                  <IonIcon slot="start" icon={person} aria-hidden="true" />{t('leads.addMember')}
                </IonButton>
                <IonButton expand="block" fill="clear" color="medium" disabled={busy}
                  onClick={() => void setStatus('lost', null, 'leads.lostDone')} data-testid="lead-lost">
                  <IonIcon slot="start" icon={cross} aria-hidden="true" />{t('leads.lost')}
                </IonButton>
              </>
            )}
            {isOpen(lead) && calling && (
              <div className="lead-called">
                <div className="field-label">{t('leads.calledTitle')}</div>
                <FollowUpChips onChange={(day) => void setStatus('contacted', day, 'leads.calledDone')} />
              </div>
            )}
            {lead.status === 'lost' && (
              <IonButton expand="block" fill="outline" disabled={busy} onClick={() => void setStatus('new', dayFromToday(1), 'leads.reopened')}>
                <IonIcon slot="start" icon={undo} aria-hidden="true" />{t('leads.reopen')}
              </IonButton>
            )}
            {lead.status === 'joined' && (
              <>
                <p className="muted">{t('leads.joinedAs', { when: lead.closedAt ? timeAgo(lead.closedAt) : '' })}</p>
                {lead.memberId && (
                  <IonButton expand="block" onClick={() => onOpenMember(lead.memberId!)}>{t('leads.openMember')}</IonButton>
                )}
              </>
            )}
            <IonButton expand="block" fill="clear" color="danger" disabled={busy} onClick={() => void remove()} data-testid="lead-remove">
              <IonIcon slot="start" icon={trash} aria-hidden="true" />{t('leads.removeYes')}
            </IonButton>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
