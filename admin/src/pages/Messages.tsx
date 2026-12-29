import {
  IonButton, IonInput, IonItem, IonLabel, IonList, IonNote, IonSegment, IonSegmentButton, IonSelect, IonSelectOption,
  IonTextarea, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@gymo/components/Mascot';
import type { AdminGym, PlatformAudience } from '@gymo/data/types';
import { timeAgo } from '@gymo/lib/dates';
import { toast, useAction } from '@gymo/lib/notify';
import { adminApi } from '../adminApi';
import { useAdminMessages } from '../queries';

const AUDIENCES: PlatformAudience[] = ['teams', 'members', 'everyone'];
const ALL = 'all';

/** The Gymo team writes to gym teams, members or everyone, in every gym or one, and sees what was sent. */
export default function Messages({ gyms }: { gyms: AdminGym[] }) {
  const { t } = useTranslation();
  const { data: sent = [] } = useAdminMessages();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [form, setForm] = useState({ audience: 'teams' as PlatformAudience, gym: ALL, title: '', body: '' });

  const send = () => {
    const title = form.title.trim();
    if (!title) {
      toast.warning(t('errors.required'));
      return;
    }
    const where = form.gym === ALL ? t('admin.messages.allGyms') : gyms.find((g) => g.id === form.gym)?.name ?? '';
    void presentAlert({
      header: t('admin.messages.title'),
      message: t('admin.messages.confirm', { title, who: t(`admin.messages.audience.${form.audience}`), where }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('admin.messages.send'),
          handler: () => void run(
            () => adminApi.adminSendMessage(form.audience, form.gym === ALL ? null : form.gym, title, form.body),
            { loading: 'toast.working', success: (n: number) => t('admin.messages.sent', { count: n }) },
          ).then((n) => n !== undefined && setForm((f) => ({ ...f, title: '', body: '' }))),
        },
      ],
    });
  };

  return (
    <>
      <section className="card" aria-labelledby="send-title">
        <h2 id="send-title" className="card-title" style={{ marginTop: 0 }}>{t('admin.messages.title')}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{t('admin.messages.hint')}</p>
        <div className="stack">
          <div>
            <p className="field-label" id="msg-to">{t('admin.messages.to')}</p>
            <IonSegment aria-labelledby="msg-to" value={form.audience} data-testid="msg-audience"
              onIonChange={(e) => setForm({ ...form, audience: e.detail.value as PlatformAudience })}>
              {AUDIENCES.map((a) => (
                <IonSegmentButton key={a} value={a}><IonLabel>{t(`admin.messages.audience.${a}`)}</IonLabel></IonSegmentButton>
              ))}
            </IonSegment>
            <p className="muted field-hint">{t(`admin.messages.audienceHint.${form.audience}`)}</p>
          </div>
          <IonSelect label={t('admin.messages.gym')} labelPlacement="stacked" fill="outline" interface="action-sheet"
            value={form.gym} onIonChange={(e) => setForm({ ...form, gym: String(e.detail.value) })} data-testid="msg-gym">
            <IonSelectOption value={ALL}>{t('admin.messages.allGyms')}</IonSelectOption>
            {gyms.map((g) => <IonSelectOption key={g.id} value={g.id}>{g.name}</IonSelectOption>)}
          </IonSelect>
          <IonInput label={t('admin.messages.subject')} labelPlacement="stacked" fill="outline" maxlength={120} counter
            value={form.title} onIonInput={(e) => setForm({ ...form, title: String(e.detail.value ?? '') })} data-testid="msg-title" />
          <IonTextarea label={t('admin.messages.body')} labelPlacement="stacked" fill="outline" autoGrow rows={4} maxlength={1000} counter
            value={form.body} onIonInput={(e) => setForm({ ...form, body: String(e.detail.value ?? '') })} data-testid="msg-body" />
          <IonButton expand="block" disabled={busy} onClick={send} data-testid="msg-send">{t('admin.messages.send')}</IonButton>
        </div>
      </section>

      <h2 className="section-title">{t('admin.messages.sentTitle')}</h2>
      {sent.length === 0 ? <EmptyState>{t('admin.messages.none')}</EmptyState> : (
        <IonList inset data-testid="msg-sent">
          {sent.map((m) => (
            <IonItem key={m.id}>
              <IonLabel className="ion-text-wrap">
                <h3>{m.title}</h3>
                {m.body && <p>{m.body}</p>}
                <IonNote style={{ fontSize: 'var(--fs-caption)' }}>
                  {t(`admin.messages.audience.${m.audience}`)} · {m.gymName ?? t('admin.messages.allGyms')} · {t('admin.messages.recipients', { count: m.recipients })} · {timeAgo(m.createdAt)}
                </IonNote>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      )}
    </>
  );
}
