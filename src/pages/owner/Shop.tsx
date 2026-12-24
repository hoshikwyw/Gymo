import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonNote, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToggle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import DeskSyncBanner from '../../components/DeskSyncBanner';
import { api } from '../../data/api';
import { useGymUsers, useProducts, useSales } from '../../data/queries';
import type { PaymentMethod, Product, Sale } from '../../data/types';
import i18n from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { closeTime } from '../../lib/cash';
import { formatMMK, todayKey } from '../../lib/dates';
import { add, edit, minus, undo } from '../../lib/icons';
import { toast, useAction } from '../../lib/notify';
import { useDeskAction, useMyOutbox } from '../../lib/outbox';
import { saleText, stockLeft } from '../../lib/shop';
import { useIsOwner, useSession } from '../../store/session';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

/** The gym shop: the front desk taps items into a sale; the owner also keeps the list of products. */
export default function Shop() {
  const { t } = useTranslation();
  const isOwner = useIsOwner();
  const [tab, setTab] = useState<'sell' | 'products'>('sell');

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('shop.title')}</IonTitle>
        </IonToolbar>
        {isOwner && (
          <IonToolbar>
            <IonSegment value={tab} onIonChange={(e) => setTab(e.detail.value as 'sell' | 'products')}>
              <IonSegmentButton value="sell"><IonLabel>{t('shop.sellTab')}</IonLabel></IonSegmentButton>
              <IonSegmentButton value="products"><IonLabel>{t('shop.productsTab')}</IonLabel></IonSegmentButton>
            </IonSegment>
          </IonToolbar>
        )}
      </IonHeader>
      <IonContent fullscreen>
        <DeskSyncBanner />
        {tab === 'sell' ? <SellView onAddProducts={() => setTab('products')} /> : <ProductsView />}
      </IonContent>
    </IonPage>
  );
}

function SellView({ onAddProducts }: { onAddProducts: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const isOwner = useIsOwner();
  const { data: products = [] } = useProducts();
  const { data: sales = [] } = useSales(todayKey());
  const { data: people = [] } = useGymUsers();
  const outbox = useMyOutbox();
  const view = useBranchView();
  const desk = useDeskAction();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const onSale = products.filter((x) => x.active);
  const lines = onSale.filter((x) => cart[x.id] > 0).map((x) => ({ product: x, qty: cart[x.id] }));
  const total = lines.reduce((s, l) => s + l.product.price * l.qty, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  // Sales saved offline already took their items off the shelf.
  const queued = outbox.filter((i) => !i.failed && i.action.kind === 'sale');
  const left = (x: Product) => stockLeft(x, queued, cart[x.id] ?? 0);
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? '—';

  const change = (x: Product, by: number) => setCart((c) => {
    const next = Math.max(0, (c[x.id] ?? 0) + by);
    if (by > 0 && x.stock !== null && left(x) <= 0) return c;
    return { ...c, [x.id]: next };
  });

  const sell = async () => {
    const ok = await desk.send({
      kind: 'sale', memberId: '', method, branchId: view.at, total, items: count,
      lines: lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
    }, { loading: 'toast.saving', success: (s: Sale) => i18n.t('shop.soldToast', { amount: formatMMK(s.total) }) });
    if (ok) { setCart({}); setMethod('cash'); }
  };

  const takeBack = (s: Sale) =>
    presentAlert({
      header: t('shop.undoTitle'),
      message: t('shop.undoAsk', { what: saleText(s), amount: formatMMK(s.total) }),
      buttons: [
        { text: t('booking.keep'), role: 'cancel' },
        { text: t('shop.undo'), role: 'destructive', handler: () => void run(() => api.undoSale(s.id), { loading: 'toast.working', success: 'shop.undone' }) },
      ],
    });

  if (onSale.length === 0) {
    return (
      <div className="empty shop-empty">
        <p>{t(isOwner ? 'shop.noneOwner' : 'shop.noneDesk')}</p>
        {isOwner && <IonButton onClick={onAddProducts}><IonIcon slot="start" icon={add} />{t('shop.addProduct')}</IonButton>}
      </div>
    );
  }

  return (
    <>
      <div className="shop-grid" role="list">
        {onSale.map((x) => {
          const n = left(x);
          const out = x.stock !== null && n <= 0 && !cart[x.id];
          return (
            <button key={x.id} type="button" role="listitem" className={`shop-tile${cart[x.id] ? ' picked' : ''}${out ? ' out' : ''}`}
              disabled={out} onClick={() => change(x, 1)} aria-label={t('shop.addOne', { name: x.name })}>
              {cart[x.id] > 0 && <span className="shop-count" aria-hidden="true">{cart[x.id]}</span>}
              <strong>{x.name}</strong>
              <span className="shop-price">{formatMMK(x.price)}</span>
              {x.stock !== null && (
                <span className={`shop-stock${n <= x.lowAt ? ' low' : ''}`}>{out ? t('shop.soldOut') : t('shop.left', { count: n })}</span>
              )}
            </button>
          );
        })}
      </div>

      {lines.length > 0 && (
        <div className="card shop-cart">
          {lines.map((l) => (
            <div key={l.product.id} className="row shop-line">
              <span className="shop-line-name">{l.product.name}</span>
              <IonButton fill="clear" size="small" aria-label={t('shop.removeOne', { name: l.product.name })} onClick={() => change(l.product, -1)}>
                <IonIcon slot="icon-only" icon={minus} />
              </IonButton>
              <strong className="shop-qty">{l.qty}</strong>
              <IonButton fill="clear" size="small" aria-label={t('shop.addOne', { name: l.product.name })} disabled={l.product.stock !== null && left(l.product) <= 0}
                onClick={() => change(l.product, 1)}>
                <IonIcon slot="icon-only" icon={add} />
              </IonButton>
              <span className="shop-line-total">{formatMMK(l.product.price * l.qty)}</span>
            </div>
          ))}
          <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
            {METHODS.map((m) => <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>)}
          </IonSegment>
          <IonButton expand="block" disabled={desk.busy} onClick={() => void sell()}>{t('shop.sell', { amount: formatMMK(total) })}</IonButton>
          <IonButton expand="block" fill="clear" color="medium" onClick={() => setCart({})}>{t('shop.clear')}</IonButton>
        </div>
      )}

      <h2 className="section-title">{t('shop.today')}</h2>
      {sales.length === 0 ? (
        <div className="empty">{t('shop.noSales')}</div>
      ) : (
        <IonList inset className="shop-sales">
          {sales.map((s) => (
            <IonItem key={s.id}>
              <IonLabel className="ion-text-wrap">
                <h3>{saleText(s)}</h3>
                <p>{closeTime(s.soldAt, lang, t('common.today'))} · {t(`pay.${s.method}`)} · {nameOf(s.soldBy)}</p>
              </IonLabel>
              <IonNote slot="end" className="expense-amount">{formatMMK(s.total)}</IonNote>
              <IonButton slot="end" fill="clear" color="medium" disabled={busy} aria-label={t('shop.undoTitle')} onClick={() => takeBack(s)}>
                <IonIcon slot="icon-only" icon={undo} />
              </IonButton>
            </IonItem>
          ))}
        </IonList>
      )}
      <div style={{ height: 24 }} />
    </>
  );
}

/** The owner's list of products: add, change, restock, take off the shop. */
function ProductsView() {
  const { t } = useTranslation();
  const { data: products = [] } = useProducts();
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const [open, setOpen] = useState<Product | 'new' | null>(null);

  const restock = (x: Product) =>
    presentAlert({
      header: t('shop.restockTitle', { name: x.name }),
      message: t('shop.restockAsk'),
      inputs: [
        { name: 'qty', type: 'number', placeholder: t('shop.restockQty'), attributes: { min: 1, inputmode: 'numeric', 'aria-label': t('shop.restockQty') } },
        { name: 'cost', type: 'number', placeholder: t('shop.restockCost'), attributes: { min: 0, inputmode: 'numeric', 'aria-label': t('shop.restockCost') } },
      ],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('shop.restock'),
          handler: (v: { qty?: string; cost?: string }) => {
            const qty = Math.floor(Number(v.qty));
            const cost = Math.floor(Number(v.cost));
            if (!(qty > 0)) { toast.warning(t('shop.restockQtyNeeded')); return false; }
            void run(() => api.restockProduct(x.id, qty, cost > 0 ? cost : null), {
              loading: 'toast.saving', success: (p) => i18n.t('shop.restocked', { name: p.name, count: p.stock ?? 0 }),
            });
          },
        },
      ],
    });

  return (
    <>
      <div className="pad">
        <IonButton expand="block" onClick={() => setOpen('new')}><IonIcon slot="start" icon={add} />{t('shop.addProduct')}</IonButton>
      </div>
      {products.length === 0 ? (
        <div className="empty">{t('shop.noProducts')}</div>
      ) : (
        <IonList inset className="shop-products">
          {products.map((x) => (
            <IonItem key={x.id} className={x.active ? '' : 'off'}>
              <IonLabel className="ion-text-wrap">
                <h3>{x.name}<span className="muted"> · {formatMMK(x.price)}</span></h3>
                <p>
                  {!x.active ? t('shop.offShop')
                    : x.stock === null ? t('shop.notCounted')
                      : <span className={x.stock <= x.lowAt ? 'shop-low' : ''}>{x.stock === 0 ? t('shop.soldOut') : t('shop.left', { count: x.stock })}</span>}
                </p>
              </IonLabel>
              {x.active && x.stock !== null && (
                <IonButton slot="end" fill="outline" size="small" onClick={() => restock(x)}>{t('shop.restock')}</IonButton>
              )}
              <IonButton slot="end" fill="clear" color="medium" aria-label={`${t('common.edit')}: ${x.name}`} onClick={() => setOpen(x)}>
                <IonIcon slot="icon-only" icon={edit} />
              </IonButton>
            </IonItem>
          ))}
        </IonList>
      )}
      <ProductModal key={open === null ? 'closed' : open === 'new' ? 'new' : open.id} product={open} onClose={() => setOpen(null)} />
    </>
  );
}

function ProductModal({ product, onClose }: { product: Product | 'new' | null; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId);
  const { run, busy } = useAction();
  const existing = product && product !== 'new' ? product : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [price, setPrice] = useState(existing?.price ?? 0);
  const [counted, setCounted] = useState(existing ? existing.stock !== null : true);
  const [stock, setStock] = useState(0);
  const [lowAt, setLowAt] = useState(existing?.lowAt ?? 5);
  const [active, setActive] = useState(existing?.active ?? true);
  const ok = name.trim().length > 0 && price > 0;

  const save = async () => {
    const done = await run(() => api.saveProduct(gymId!, {
      name, price, lowAt, active, ...(existing ? {} : { stock: counted ? stock : null }),
    }, existing?.id), { loading: 'toast.saving', success: existing ? 'shop.productSaved' : 'shop.productAdded' });
    if (done) onClose();
  };
  const whole = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

  return (
    <IonModal isOpen={product !== null} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{existing ? t('shop.editProduct') : t('shop.addProduct')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy || !ok} onClick={() => void save()}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('shop.name')} labelPlacement="stacked" fill="outline" maxlength={60} placeholder={t('shop.namePlaceholder')}
            value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
          <IonInput label={t('shop.price')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
            value={price || ''} onIonInput={(e) => setPrice(whole(e.detail.value))} />
          {!existing && (
            <IonItem lines="none" className="monthly-toggle">
              <IonToggle checked={counted} onIonChange={(e) => setCounted(e.detail.checked)}>{t('shop.countStock')}</IonToggle>
            </IonItem>
          )}
          {!existing && counted && (
            <IonInput label={t('shop.stockNow')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              value={stock || ''} onIonInput={(e) => setStock(whole(e.detail.value))} />
          )}
          {(existing ? existing.stock !== null : counted) && (
            <IonInput label={t('shop.lowAt')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" helperText={t('shop.lowAtHint')}
              value={lowAt} onIonInput={(e) => setLowAt(whole(e.detail.value))} />
          )}
          {!existing && !counted && <p className="muted" style={{ margin: 0 }}>{t('shop.notCountedHint')}</p>}
          {existing && (
            <IonItem lines="none" className="monthly-toggle">
              <IonToggle checked={active} onIonChange={(e) => setActive(e.detail.checked)}>{t('shop.onShop')}</IonToggle>
            </IonItem>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
