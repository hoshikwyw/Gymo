import {
  IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem,
  IonLabel, IonList, IonModal, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import StatusBadge from '../../components/StatusBadge';
import { api } from '../../data/api';
import { useMembers } from '../../data/queries';
import { daysLeft, membershipStatus, membershipText, type MembershipStatus } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { useIsOwner, useSession } from '../../store/session';
import UserAvatar from '../../components/UserAvatar';
import { add, clear, search } from '../../lib/icons';

type Filter = 'all' | MembershipStatus;

export default function Members() {
  const { t } = useTranslation();
  const { data: members = [], isPending, isError, refetch } = useMembers();
  const [query, setQuery] = useState('');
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
                <IonLabel>
                  <h3>{m.name}</h3>
                  <p>{m.phone}</p>
                </IonLabel>
                <div slot="end" className="member-end">
                  <StatusBadge end={m.membershipEnd} pausedUntil={m.pausedUntil} />
                  {m.membershipEnd && <span>{membershipText(t, m.membershipEnd)}</span>}
                </div>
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

function AddMemberModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gymId = useSession((s) => s.gymId)!;
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: '', phone: '' });

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const member = await run(() => api.addMember(gymId, form), { loading: 'toast.saving', success: 'toast.memberAdded' });
    if (member) {
      setForm({ name: '', phone: '' });
      onClose();
      // Straight to the member page so the owner can record the first payment.
      navigate(`/owner/members/${member.id}`);
    }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('members.add')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonInput
          label={t('me.name')}
          labelPlacement="stacked"
          fill="outline"
          value={form.name}
          onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })}
        />
        <div style={{ height: 12 }} />
        <IonInput
          label={t('auth.phone')}
          labelPlacement="stacked"
          fill="outline"
          type="tel"
          inputmode="tel"
          placeholder="09 xxx xxx xxx"
          value={form.phone}
          onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })}
        />
      </IonContent>
    </IonModal>
  );
}
