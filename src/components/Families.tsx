import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonSearchbar,
  IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useFamilies, useGym, useMembers, useMyFamily, usePayments } from '../data/queries';
import type { Family, FamilyPrice, Payment, PaymentMethod, User } from '../data/types';
import i18n from '../i18n';
import { useBranchView } from '../lib/branches';
import { formatDate, formatMMK, todayKey } from '../lib/dates';
import {
  FAMILY_MAX, FAMILY_MIN, FAMILY_MONTHS, familyEnd, gainingDays, familyMembers, familyMonth, familyPricesFor,
} from '../lib/families';
import { add, clear, people as peopleIcon, search, trash } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { useDeskAction, useOnline } from '../lib/outbox';
import ChipButton from './ChipButton';
import { ProofPicker, useRepeatCheck } from './PaymentProof';
import { IconTile, Money } from './Tiles';
import UserAvatar from './UserAvatar';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

// ---------------------------------------------------------------- the owner's prices

/** In More: the family prices (people · months · price), with a window to change them. */
export function FamilyPricingCard() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const [open, setOpen] = useState(false);
  if (!gym) return null;
  const prices = gym.familyPricing ?? [];
  return (
    <>
      <IonList inset className="family-pricing">
        <IonItem button detail onClick={() => setOpen(true)}>
          <IconTile slot="start" icon={peopleIcon} tone="purple" />
          <IonLabel className="ion-text-wrap">
            <h3>{t('family.pricesTitle')}</h3>
            <p>{prices.length ? prices.map((p) => priceText(p)).join(' · ') : t('family.pricesNone')}</p>
          </IonLabel>
        </IonItem>
      </IonList>
      <IonModal isOpen={open} onDidDismiss={() => setOpen(false)} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
        <IonHeader>
          <IonToolbar>
            <IonButtons slot="start"><IonButton onClick={() => setOpen(false)}>{t('common.cancel')}</IonButton></IonButtons>
            <IonTitle>{t('family.pricesTitle')}</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">{open && <FamilyPricingForm gymId={gym.id} initial={prices} onDone={() => setOpen(false)} />}</IonContent>
      </IonModal>
    </>
  );
}

const priceText = (p: FamilyPrice) =>
  `${i18n.t('family.people', { count: p.people })}, ${i18n.t('members.months', { count: p.months })} ${formatMMK(p.price)}`;

function FamilyPricingForm({ gymId, initial, onDone }: { gymId: string; initial: FamilyPrice[]; onDone: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [rows, setRows] = useState<FamilyPrice[]>(initial.length ? initial : [{ people: 2, months: 1, price: 0 }]);
  const set = (i: number, patch: Partial<FamilyPrice>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const save = () => {
    const clean = rows.filter((r) => r.price > 0 || r.months > 0);
    if (clean.some((r) => !Number.isInteger(r.months) || r.months < 1 || r.months > 36 || !Number.isInteger(r.price) || r.price < 1)) {
      return void toast.warning(t('family.priceWrong'));
    }
    if (new Set(clean.map((r) => `${r.people}-${r.months}`)).size !== clean.length) return void toast.warning(t('errors.familyPriceTwice'));
    void run(() => api.setFamilyPricing(gymId, clean), { loading: 'toast.saving', success: 'family.pricesSaved' }).then((g) => g && onDone());
  };

  return (
    <div className="stack family-pricing-form">
      <p className="muted" style={{ margin: 0 }}>{t('family.pricesHint')}</p>
      {rows.map((r, i) => (
        <div key={i} className="row family-price-row">
          <IonSelect
            label={t('family.peopleLabel')} labelPlacement="stacked" fill="outline" interface="action-sheet" value={r.people}
            onIonChange={(e) => set(i, { people: Number(e.detail.value) })}
          >
            {[2, 3, 4, 5].map((n) => <IonSelectOption key={n} value={n}>{n}</IonSelectOption>)}
          </IonSelect>
          <IonInput
            label={t('family.monthsLabel')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" value={r.months || ''}
            onIonInput={(e) => set(i, { months: Number(e.detail.value) || 0 })}
          />
          <IonInput
            label={t('family.priceLabel')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" value={r.price || ''}
            onIonInput={(e) => set(i, { price: Number(e.detail.value) || 0 })}
          />
          <IonButton fill="clear" color="medium" aria-label={t('common.delete')} onClick={() => setRows(rows.filter((_, k) => k !== i))}>
            <IonIcon slot="icon-only" icon={trash} />
          </IonButton>
        </div>
      ))}
      {rows.length < 12 && (
        <IonButton fill="outline" expand="block" onClick={() => setRows([...rows, { people: 2, months: 1, price: 0 }])}>
          <IonIcon slot="start" icon={add} aria-hidden="true" />{t('family.addPrice')}
        </IonButton>
      )}
      <IonButton expand="block" disabled={busy} onClick={save}>{t('common.save')}</IonButton>
    </div>
  );
}

// ---------------------------------------------------------------- at the desk

/** On a member's page: their family (who, who pays, when each ends) with Renew together, or a way to make one. */
export function MemberFamilyCard({ member }: { member: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: families = [] } = useFamilies();
  const { data: members = [] } = useMembers();
  const [editing, setEditing] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const family = families.find((f) => f.id === member.familyId);

  if (!family) {
    return (
      <>
        <IonList inset className="member-family">
          <IonItem button detail onClick={() => setEditing(true)} data-testid="family-make">
            <IconTile slot="start" icon={peopleIcon} tone="purple" />
            <IonLabel>{t('family.label')}</IonLabel>
            <span slot="end" className="muted">{t('family.make')}</span>
          </IonItem>
        </IonList>
        <FamilyEditorModal isOpen={editing} first={member} onClose={() => setEditing(false)} />
      </>
    );
  }
  const people = familyMembers(members, family.id, family.payerId);
  return (
    <div className="card family-card">
      <div className="row">
        <IconTile icon={peopleIcon} tone="purple" />
        <div style={{ minWidth: 0 }}>
          <p className="card-title" style={{ margin: 0 }}>{t('family.label')}</p>
          <strong className="family-name">{family.name}</strong>
        </div>
      </div>
      <ul className="family-people">
        {people.map((m) => (
          <li key={m.id}>
            <span className="family-person">{m.name}{m.id === family.payerId && <span className="family-payer">{t('family.pays')}</span>}</span>
            <span className="muted">{m.membershipEnd ? formatDate(m.membershipEnd, lang) : t('common.none')}</span>
          </li>
        ))}
      </ul>
      <div className="action-stack">
        <IonButton expand="block" onClick={() => setRenewing(true)} data-testid="family-renew">{t('family.renew')}</IonButton>
        <IonButton expand="block" fill="outline" onClick={() => setEditing(true)}>{t('family.edit')}</IonButton>
      </div>
      <FamilyEditorModal isOpen={editing} family={family} onClose={() => setEditing(false)} />
      <RenewFamilyModal family={renewing ? family : undefined} people={people} onClose={() => setRenewing(false)} />
    </div>
  );
}

/** Making a family (starting with `first`) or changing one: name, members, who pays; or breaking it up. */
function FamilyEditorModal({ isOpen, family, first, onClose }: { isOpen: boolean; family?: Family; first?: User; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(family ? 'family.edit' : 'family.make')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{isOpen && <FamilyEditor family={family} first={first} onDone={onClose} />}</IonContent>
    </IonModal>
  );
}

function FamilyEditor({ family, first, onDone }: { family?: Family; first?: User; onDone: () => void }) {
  const { t } = useTranslation();
  const { data: members = [] } = useMembers();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [ids, setIds] = useState<string[]>(() =>
    family ? familyMembers(members, family.id, family.payerId).map((m) => m.id) : first ? [first.id] : []);
  const [payer, setPayer] = useState(family?.payerId ?? first?.id ?? '');
  const [name, setName] = useState(family?.name ?? (first ? t('family.defaultName', { name: first.name }) : ''));
  const [query, setQuery] = useState('');
  const chosen = ids.map((id) => members.find((m) => m.id === id)).filter((m): m is User => !!m);
  const q = query.trim().toLowerCase();
  const matches = q
    ? members.filter((m) => !ids.includes(m.id)
        && (m.name.toLowerCase().includes(q) || m.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')))).slice(0, 8)
    : [];
  const inOther = (m: User) => !!m.familyId && m.familyId !== family?.id;

  const save = () => {
    if (ids.length < FAMILY_MIN || ids.length > FAMILY_MAX) return void toast.warning(t('errors.familySize'));
    if (!name.trim()) return void toast.warning(t('family.nameMissing'));
    const payerId = ids.includes(payer) ? payer : ids[0];
    void run(() => api.saveFamily(chosen[0].gymId, { id: family?.id, name, memberIds: ids, payerId }), {
      loading: 'toast.saving', success: family ? 'family.saved' : 'family.made',
    }).then((f) => f && onDone());
  };

  const breakUp = () => family && presentAlert({
    header: t('family.breakTitle', { name: family.name }),
    message: t('family.breakHint'),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('family.breakYes'), role: 'destructive',
        handler: () => void run(() => api.deleteFamily(family.id), { loading: 'toast.working', success: 'family.broken' }).then((r) => r && onDone()),
      },
    ],
  });

  return (
    <div className="stack family-editor">
      <IonInput
        label={t('family.nameLabel')} labelPlacement="stacked" fill="outline" maxlength={60} value={name}
        onIonInput={(e) => setName(e.detail.value ?? '')} data-testid="family-name"
      />
      <div>
        <p className="card-title">{t('family.whoLabel', { count: ids.length, max: FAMILY_MAX })}</p>
        <IonList inset className="flush">
          {chosen.map((m) => (
            <IonItem key={m.id}>
              <UserAvatar slot="start" id={m.id} />
              <IonLabel><h3>{m.name}</h3><p>{m.phone}</p></IonLabel>
              <div slot="end" className="row family-row-end">
                <ChipButton selected={m.id === payer} onClick={() => setPayer(m.id)}>{t('family.pays')}</ChipButton>
                <IonButton fill="clear" color="medium" aria-label={t('family.removeFrom', { name: m.name })}
                  onClick={() => setIds(ids.filter((x) => x !== m.id))}>
                  <IonIcon slot="icon-only" icon={clear} />
                </IonButton>
              </div>
            </IonItem>
          ))}
        </IonList>
        <p className="muted family-hint">{t('family.payerHint')}</p>
      </div>
      {ids.length < FAMILY_MAX && (
        <>
          <IonSearchbar searchIcon={search} clearIcon={clear} placeholder={t('family.add')} value={query} debounce={100}
            onIonInput={(e) => setQuery(String(e.detail.value ?? ''))} data-testid="family-search" />
          {matches.length > 0 && (
            <IonList inset className="flush">
              {matches.map((m) => (
                <IonItem key={m.id} button={!inOther(m)} disabled={inOther(m)} detail={false}
                  onClick={() => { if (inOther(m)) return; setIds([...ids, m.id]); setQuery(''); }}>
                  <UserAvatar slot="start" id={m.id} />
                  <IonLabel><h3>{m.name}</h3><p>{inOther(m) ? t('family.inOther') : m.phone}</p></IonLabel>
                </IonItem>
              ))}
            </IonList>
          )}
        </>
      )}
      <IonButton expand="block" disabled={busy || ids.length < FAMILY_MIN} onClick={save} data-testid="family-save">
        {t(family ? 'common.save' : 'family.make')}
      </IonButton>
      {family && <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={breakUp}>{t('family.break')}</IonButton>}
    </div>
  );
}

/** Renewing the whole family: one payment by the payer, everyone ends on the same day. */
function RenewFamilyModal({ family, people, onClose }: { family?: Family; people: User[]; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={!!family} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('family.renewTitle', { count: people.length })}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{family && <RenewFamilyForm family={family} people={people} onDone={onClose} />}</IonContent>
    </IonModal>
  );
}

function RenewFamilyForm({ family, people, onDone }: { family: Family; people: User[]; onDone: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: gym } = useGym();
  const { send, busy } = useDeskAction();
  const { check, checking } = useRepeatCheck();
  const online = useOnline();
  const { at } = useBranchView();
  const prices = familyPricesFor(gym, people.length);
  const options = prices.length ? prices.map((p) => p.months) : FAMILY_MONTHS;
  const [months, setMonths] = useState(options[0]);
  const priceFor = (m: number) => prices.find((p) => p.months === m)?.price;
  const [amount, setAmount] = useState<number | null>(priceFor(options[0]) ?? null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');
  const [parts, setParts] = useState(false);
  const [paidNow, setPaidNow] = useState<number | null>(null);
  const payer = people.find((m) => m.id === family.payerId);
  const inParts = parts && !!gym?.allowOwing;
  const total = amount ?? 0;
  const owe = inParts ? total - (paidNow ?? 0) : 0;
  const partsWrong = inParts && (!paidNow || paidNow < 1 || paidNow >= total);
  const ends = familyEnd(people, months);
  const [gaining] = useState(() => gainingDays(people));

  const pick = (m: number) => {
    setMonths(m);
    const p = priceFor(m);
    if (p) setAmount(p);
  };

  const save = async () => {
    if (!payer) return void toast.warning(t('errors.familyNoPayer'));
    if (amount == null || amount < 0) return void toast.warning(t('family.amountMissing'));
    if (partsWrong) return void toast.warning(t('owed.paidNowWrong'));
    const wallet = method !== 'cash';
    const answer = wallet && navigator.onLine ? await check(payer.gymId, method, number) : 'new';
    if (!answer) return;
    const ok = await send<Payment>({
      kind: 'renewFamily', memberId: payer.id, familyId: family.id, people: people.length, months,
      amount: inParts ? paidNow! : total, method, transactionNo: wallet ? number : undefined, allowRepeat: answer === 'repeat',
      branchId: at, ...(inParts ? { owed: owe } : {}), ...(wallet && navigator.onLine && proof ? { proof } : {}),
    }, {
      loading: 'toast.saving',
      success: () => i18n.t('family.renewed', { count: people.length, date: formatDate(ends.toISOString(), i18n.language) }),
    });
    if (ok) onDone();
  };

  return (
    <div className="stack renew-family-form">
      <div>
        <p className="card-title">{t('family.label')} · {family.name}</p>
        <p className="muted" style={{ margin: 0 }}>{t('family.paidBy', { name: payer?.name ?? '' })}</p>
      </div>
      <div className="chips">
        {options.map((m) => (
          <ChipButton key={m} selected={m === months} onClick={() => pick(m)}>
            {t('members.months', { count: m })}{priceFor(m) ? ` · ${formatMMK(priceFor(m)!)}` : ''}
          </ChipButton>
        ))}
      </div>
      {!prices.length && <p className="muted" style={{ margin: 0 }}>{t('family.noPrice', { count: people.length })}</p>}
      <p className="family-ends" data-testid="family-ends">{t('family.allEnd', { date: formatDate(ends.toISOString(), lang) })}</p>
      {gaining.length > 0 && (
        <p className="family-gain" role="note" data-testid="family-gain">{t('family.lineUp', { names: gaining.map((m) => m.name).join(', ') })}</p>
      )}
      <IonInput
        label={t(inParts ? 'owed.price' : 'members.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
        value={amount ?? ''} onIonInput={(e) => setAmount(e.detail.value ? Number(e.detail.value) || 0 : null)}
      />
      {gym?.allowOwing && (
        <div className="owe-toggle">
          <ChipButton selected={parts} onClick={() => { setParts(!parts); setPaidNow(null); }}>{t('owed.payInParts')}</ChipButton>
        </div>
      )}
      {inParts && (
        <>
          <IonInput
            className="owe-paid-now" label={t('owed.paidNow')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={paidNow ?? ''} helperText={t('owed.paidNowHint')}
            onIonInput={(e) => setPaidNow(e.detail.value ? Number(e.detail.value) || 0 : null)}
          />
          {!partsWrong && <p className="owe-left">{t('owed.stillOwes', { amount: formatMMK(owe) })}</p>}
        </>
      )}
      <div>
        <p className="card-title">{t('members.method')}</p>
        <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
          {METHODS.map((m) => (
            <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>
          ))}
        </IonSegment>
      </div>
      {method !== 'cash' && (
        <>
          {online ? <ProofPicker photo={proof} onChange={setProof} /> : <p className="muted">{t('offline.noProof')}</p>}
          <IonInput
            label={t('proof.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
            maxlength={60} helperText={t('proof.numberHint')} value={number} onIonInput={(e) => setNumber(e.detail.value ?? '')}
          />
        </>
      )}
      <IonButton expand="block" disabled={busy || checking || amount == null || partsWrong} onClick={() => void save()} data-testid="family-renew-save">
        {t('family.renew')}{amount != null ? ` · ${formatMMK(inParts && paidNow ? paidNow : total)}` : ''}
      </IonButton>
    </div>
  );
}

// ---------------------------------------------------------------- the member and the report

/** On the member's Me tab: their family, who pays, and that they renew together. */
export function MyFamilyCard({ member }: { member: User }) {
  const { t } = useTranslation();
  const { data: rows = [] } = useMyFamily(member.familyId ? member.id : undefined);
  if (!member.familyId || rows.length === 0) return null;
  return (
    <div className="card my-family">
      <p className="card-title">{t('family.mineTitle')}</p>
      <strong className="family-name">{rows[0].familyName}</strong>
      <ul className="family-people">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="family-person">{r.me ? t('family.you', { name: r.name }) : r.name}{r.payer && <span className="family-payer">{t('family.pays')}</span>}</span>
          </li>
        ))}
      </ul>
      <p className="muted" style={{ margin: 0 }}>{t('family.mineHint')}</p>
    </div>
  );
}

/** The month's report: family renewals, what they brought in and how many people they covered. */
export function FamilyReportCard({ month, branch }: { month: string; branch: string | null }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: payments = [] } = usePayments();
  const inBranch = branch ? payments.filter((p) => p.branchId === branch) : payments;
  const m = familyMonth(inBranch, month, (iso) => todayKey(new Date(iso)));
  if (m.count === 0 && !(gym?.familyPricing ?? []).length) return null;
  return (
    <>
      <h2 className="section-title">{t('family.reportTitle')}</h2>
      <div className="card family-report">
        <div className="row">
          <strong>{t('family.reportRenewals', { count: m.count })}</strong>
          <span className="spacer" />
          <Money text={formatMMK(m.amount)} />
        </div>
        <p className="muted" style={{ margin: 0 }}>{t('family.reportPeople', { count: m.people })}</p>
      </div>
    </>
  );
}
