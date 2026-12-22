import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import ContactButtons from '../../components/ContactButtons';
import { useSupportPhone } from '../../data/queries';
import type { Lang } from '../../i18n';
import { LEGAL_UPDATED, legalText, type LegalPage as Page } from '../../legal/content';
import { formatDay } from '../../lib/dates';
import { homePath, useSession } from '../../store/session';

const TITLE: Record<Page, string> = { privacy: 'legal.privacy', terms: 'legal.terms', deleteAccount: 'legal.deleteAccount' };

/** Privacy policy, terms of use or how to delete an account. Open to everyone, logged in or not, for the store listings. */
export default function LegalPage({ page }: { page: Page }) {
  const { t, i18n } = useTranslation();
  const role = useSession((s) => s.role);
  const { data: phone } = useSupportPhone();
  const title = t(TITLE[page]);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref={role ? homePath(role) : '/welcome'} />
          </IonButtons>
          <IonTitle>{title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <article className="legal">
          <h1>{title}</h1>
          <p className="muted legal-meta">
            {t('legal.updated', { date: formatDay(LEGAL_UPDATED, i18n.language) })}
            <span className="legal-draft">{t('legal.draft')}</span>
          </p>
          {legalText(page, i18n.language as Lang).map((s) => (
            <section key={s.h}>
              <h2>{s.h}</h2>
              {s.p.map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
          <section className="legal-contact">
            <h2>{t('legal.contact')}</h2>
            {phone ? (
              <>
                <p className="txn-no">{phone}</p>
                <ContactButtons phone={phone} />
              </>
            ) : (
              <p>{t('forgot.noSupport')}</p>
            )}
          </section>
        </article>
      </IonContent>
    </IonPage>
  );
}
