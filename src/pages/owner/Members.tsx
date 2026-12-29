import {
  IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem,
  IonLabel, IonList, IonModal, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import StatusBadge from '../../components/StatusBadge';
import { api } from '../../data/api';
import { useGym, useMembers } from '../../data/queries';
import { BroughtByPicker } from '../../components/Referrals';
import { daysLeft, membershipStatus, membershipText, type MembershipStatus } from '../../lib/dates';
import { useAction } from '../../lib/notify';
import { isMyanmarMobile } from '../../lib/phone';
import { useIsOwner, useSession } from '../../store/session';
import UserAvatar from '../../components/UserAvatar';
import BranchPicker from '../../components/BranchPicker';
import DeskSyncBanner from '../../components/DeskSyncBanner';
import { useBranchView } from '../../lib/branches';
import { add, clear, search } from '../../lib/icons';

type Filter = 'all' | MembershipStatus;

export default function Members() {
  const { t } = useTranslation();
  const { data: allMembers = [], isPending, isError, refetch } = useMembers();
  const [query, setQuery] = useState('');
  const view = useBranchView();
  const bigText = (useSession((s) => s.textSize) ?? 'normal') !== 'normal';
  // The branch in view, but a search finds members of every branch: a membership works at all of them.
  const searching = query.trim() !== '';
  const members = searching ? allMembers : allMembers.filter(view.inView);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const isOwner = useIsOwner();

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: members.length, active: 0, paused: 0, expiring: 0, expired: 0, none: 0 };
    members.forEach((m) => c[membershipStatus(m.membershipEnd, m.pausedUntil)]++);
    return c;
  }, [members]);

  const shown = members
    .filter((m) => {
      const s = membershipStatus(m.membershipEnd, m.pausedUntil);
      if (filter === 'all') return true;
      if (filter === 'expired') return s === 'expired' || s === 'none';
      return s === filter;
    })
    .filter((m) => {
      const q = query.trim().toLowerCase();
      return !q || m.name.toLowerCase().includes(q) || m.phone.replace(/\s/g, '').includes(q.replace(/\s/g, ''));
    })
    // Most urgent first: expired and expiring members float to the top.
    .sort((a, b) => daysLeft(a.membershipEnd) - daysLeft(b.membershipEnd));

  // "Not paid" is merged into "Expired" in the filter to keep the bar short.
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('members.filterAll') },
    { value: 'active', label: t('status.active') },
    { value: 'expiring', label: t('status.expiring') },
    { value: 'expired', label: t('status.expired') },
    // Only shown while someone is paused, to keep the bar short.
    ...(counts.paused ? [{ value: 'paused' as Filter, label: t('status.paused') }] : []),
  ];

  return (
    <IonPage>
      <TabHeader title={t('members.title')} />
      <IonContent fullscreen>
        <LargeTitle title={t('members.title')}>
          <IonToolbar>
            <IonSearchbar searchIcon={search} clearIcon={clear}
              placeholder={t('common.search')}
              value={query}
              debounce={150}
              onIonInput={(e) => setQuery(String(e.detail.value ?? ''))}
            />
          </IonToolbar>
          <IonToolbar>
            <IonSegment scrollable value={filter} onIonChange={(e) => setFilter(e.detail.value as Filter)}>
              {filters.map((f) => (
                <IonSegmentButton key={f.value} value={f.value}>
                  <IonLabel>
                    {f.label} ({f.value === 'expired' ? counts.expired + counts.none : counts[f.value]})
                  </IonLabel>
                </IonSegmentButton>
              ))}
            </IonSegment>
          </IonToolbar>
        </LargeTitle>
        <DeskSyncBanner />
        <BranchPicker />
        {isPending ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : shown.length === 0 ? (
          members.length === 0 && isOwner ? (
            // A new gym: most owners already have a list somewhere.
            <EmptyState pose="welcome" action={<IonButton routerLink="/owner/more/import">{t('import.title')}</IonButton>}>
              {t('import.emptyGym')}
            </EmptyState>
          ) : (
            <EmptyState pose="search">{t('members.noMembers')}</EmptyState>
          )
        ) : (
          <IonList inset>
            {shown.map((m) => (
              <IonItem key={m.id} routerLink={`/owner/members/${m.id}`}>
                <UserAvatar slot="start" id={m.id} />
                <IonLabel className={bigText ? 'ion-text-wrap' : undefined}>
                  <h3>{m.name}</h3>
                  <p className="member-phone">{m.phone}{view.multi && m.branchId ? ` · ${view.nameOf(m.branchId)}` : ''}</p>
                  {/* With large text there is no room beside the name: the status goes under it. */}
                  {bigText && (
                    <p className="member-status-line">
                      <StatusBadge end={m.membershipEnd} pausedUntil={m.pausedUntil} />
                      {m.membershipEnd && <span>{membershipText(t, m.membershipEnd)}</span>}
                    </p>
                  )}
                </IonLabel>
                {!bigText && (
                  <div slot="end" className="member-end">
                    <StatusBadge end={m.membershipEnd} pausedUntil={m.pausedUntil} />
                    {m.membershipEnd && <span>{membershipText(t, m.membershipEnd)}</span>}
                  </div>
                )}
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 80 }} />

        <IonFab slot="fixed" vertical="bottom" horizontal="end">
          <IonFabButton aria-label={t('members.add')} onClick={() => setAdding(true)}>
            <IonIcon icon={add} />
          </IonFabButton>
        </IonFab>
        <AddMemberModal isOpen={adding} onClose={() => setAdding(false)} />
      </IonContent>
    </IonPage>
  );
}

/** Adds a member; `initial` fills in the name and phone (from an enquiry). */
export function AddMemberModal({ isOpen, onClose, initial }: { isOpen: boolean; onClose: () => void; initial?: { name: string; phone: string } }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gymId = useSession((s) => s.gymId)!;
  const { run, busy } = useAction();
  // New members get the branch in view (or the staff member's own) as their home branch.
  const { at } = useBranchView();
  const blank = { name: initial?.name ?? '', phone: initial?.phone ?? '' };
  const [form, setForm] = useState(blank);
  const [referredBy, setReferredBy] = useState<string | null>(null);
  const { data: gym } = useGym();
  // Errors show under their field, and only after the first Save, not while the owner is still typing.
  const [tried, setTried] = useState(false);
  const nameRef = useRef<HTMLIonInputElement>(null);
  const phoneRef = useRef<HTMLIonInputElement>(null);

  const nameError = !form.name.trim() ? t('errors.fieldRequired') : undefined;
  const phoneError = !form.phone.trim()
    ? t('errors.fieldRequired')
    : !isMyanmarMobile(form.phone) ? t('errors.phoneInvalid') : undefined;

  const close = () => {
    setForm(blank);
    setReferredBy(null);
    setTried(false);
    onClose();
  };

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (nameError || phoneError) {
      void (nameError ? nameRef : phoneRef).current?.setFocus();
      return;
    }
    const member = await run(() => api.addMember(gymId, { ...form, branchId: at, referredBy }), { loading: 'toast.saving', success: 'toast.memberAdded' });
    if (member) {
      close();
      // Straight to the member page so the owner can record the first payment.
      navigate(`/owner/members/${member.id}`);
    }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={close} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={close}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('members.add')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonInput
          ref={nameRef}
          label={t('me.name')}
          labelPlacement="stacked"
          fill="outline"
          // The member's name, not the owner's: the browser must not fill in the owner's own details.
          autocomplete="off"
          autocapitalize="words"
          spellcheck={false}
          enterkeyhint="next"
          className={tried && nameError ? 'ion-invalid ion-touched' : undefined}
          errorText={nameError}
          value={form.name}
          onIonInput={(e) => setForm((f) => ({ ...f, name: String(e.detail.value ?? '') }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void phoneRef.current?.setFocus();
            }
          }}
        />
        <div style={{ height: 12 }} />
        <IonInput
          ref={phoneRef}
          label={t('auth.phone')}
          labelPlacement="stacked"
          fill="outline"
          type="tel"
          inputmode="tel"
          autocomplete="off"
          enterkeyhint="done"
          placeholder="09 xxx xxx xxx"
          className={tried && phoneError ? 'ion-invalid ion-touched' : undefined}
          errorText={phoneError}
          value={form.phone}
          onIonInput={(e) => setForm((f) => ({ ...f, phone: String(e.detail.value ?? '') }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void save();
            }
          }}
        />
        {!!gym?.referralDays && (
          <>
            <div style={{ height: 12 }} />
            <BroughtByPicker value={referredBy} onChange={setReferredBy} />
          </>
        )}
      </IonContent>
    </IonModal>
  );
}
