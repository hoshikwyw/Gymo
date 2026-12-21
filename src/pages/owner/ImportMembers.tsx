import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage,
  IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../components/Mascot';
import { api } from '../../data/api';
import { AppError } from '../../data/errors';
import { useMembers } from '../../data/queries';
import { toCsv } from '../../lib/csv';
import { addMonths, formatDay, todayKey } from '../../lib/dates';
import { saveTextFile } from '../../lib/exportFile';
import { copy, download, info, upload } from '../../lib/icons';
import {
  FIELDS, MAX_IMPORT, findColumns, findDateOrder, readMembers, type Columns, type DateOrder,
} from '../../lib/memberImport';
import { useAction } from '../../lib/notify';
import { phoneKey } from '../../lib/phone';
import { parseDelimited, readSheetFile, type Sheet } from '../../lib/sheet';
import { useSession } from '../../store/session';

interface Loaded { source: string; sheet: Sheet; firstRow: number; titles: string[]; columns: Columns; order: DateOrder }

const PREVIEW = 5;
const MAX_PROBLEMS = 50;

/** 0 → "A", 27 → "AB", like the column names in Excel. */
const letter = (c: number): string => (c >= 26 ? letter(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));

/** Owner page: brings an existing member list into the gym, with a check before anything is saved. */
export default function ImportMembers() {
  const { t, i18n } = useTranslation();
  const gymId = useSession((s) => s.gymId)!;
  const { data: members } = useMembers();
  const { run, busy } = useAction();
  const picker = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLIonContentElement>(null);
  const [pasted, setPasted] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [added, setAdded] = useState<number | null>(null);

  const load = (source: string, read: () => Promise<Sheet>) =>
    run(async () => {
      const sheet = await read();
      const { columns, firstRow, titles } = findColumns(sheet);
      const count = sheet.rows.slice(firstRow).filter((r) => r.some(Boolean)).length;
      if (!count) throw new AppError('errors.listEmpty');
      setLoaded({ source, sheet, columns, firstRow, titles, order: findDateOrder(sheet.rows, columns).order });
      setAdded(null);
      void content.current?.scrollToTop();
      return count;
    }, { loading: 'import.reading', success: (count) => t('import.read', { count }) });

  const checked = useMemo(() => {
    if (!loaded) return null;
    const { sheet, firstRow, columns, order } = loaded;
    const known = new Set(members?.map((m) => phoneKey(m.phone)));
    const rows = readMembers(sheet, firstRow, columns, order);
    const good = rows.filter((r) => !r.problem);
    return {
      ready: good.filter((r) => !known.has(phoneKey(r.phone))),
      known: good.filter((r) => known.has(phoneKey(r.phone))).length,
      problems: rows.filter((r) => r.problem),
      unsureDates: findDateOrder(sheet.rows, columns).unsure,
    };
  }, [loaded, members]);

  const example = () =>
    run(() => {
      const row = (name: string, phone: string, months: number, joined: number) =>
        [name, phone, todayKey(addMonths(new Date(), months)), todayKey(addMonths(new Date(), joined))];
      return saveTextFile('gymo-example.csv', toCsv(
        FIELDS.map((f) => t(`import.${f}`)),
        [row('Ma Su Su', '09 250 123 456', 1, -3), row('ကိုမင်းမင်း', '09 420 123 456', 2, -10)],
      ));
    }, {
      loading: 'export.preparing',
      success: (r) => t(r === 'downloaded' ? 'export.downloaded' : r === 'shared' ? 'export.shared' : 'export.cancelled'),
    });

  const save = async () => {
    const list = checked!.ready.map(({ name, phone, ends, joined }) => ({ name, phone, ends, joined }));
    const count = await run(async () => {
      if (list.length > MAX_IMPORT) throw new AppError('errors.tooManyRows');
      return api.importMembers(gymId, list);
    }, { loading: 'import.adding', success: (n) => t('import.added', { count: n }) });
    if (count === undefined) return;
    setAdded(count);
    void content.current?.scrollToTop();
  };

  const reset = () => {
    setLoaded(null);
    setAdded(null);
    setPasted('');
    void content.current?.scrollToTop();
  };

  const width = loaded ? Math.max(...loaded.sheet.rows.slice(0, 200).map((r) => r.length)) : 0;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('import.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen ref={content}>
        {!loaded && (
          <>
            <p className="muted pad export-intro">{t('import.intro')}</p>
            <div className="card">
              <div className="row export-head">
                <IonIcon icon={upload} color="primary" aria-hidden="true" />
                <p className="card-title">{t('import.file')}</p>
              </div>
              <p className="muted">{t('import.fileHint')}</p>
              {/* No `accept`: many Android phones label CSV files wrongly and would grey them out. */}
              <input
                ref={picker} type="file" hidden data-testid="import-file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void load(file.name, () => readSheetFile(file));
                }}
              />
              <IonButton expand="block" disabled={busy} onClick={() => picker.current?.click()}>
                <IonIcon slot="start" icon={upload} aria-hidden="true" />
                {t('import.chooseFile')}
              </IonButton>
              <IonButton expand="block" fill="clear" disabled={busy} onClick={example}>
                <IonIcon slot="start" icon={download} aria-hidden="true" />
                {t('import.example')}
              </IonButton>
            </div>
            <div className="card">
              <div className="row export-head">
                <IonIcon icon={copy} color="primary" aria-hidden="true" />
                <p className="card-title">{t('import.paste')}</p>
              </div>
              <p className="muted">{t('import.pasteHint')}</p>
              <IonTextarea
                fill="outline" rows={5} aria-label={t('import.pasteLabel')} value={pasted}
                onIonInput={(e) => setPasted(String(e.detail.value ?? ''))}
              />
              <IonButton
                expand="block" fill="outline" className="ion-margin-top" disabled={busy || !pasted.trim()}
                onClick={() => load(t('import.pasted'), async () => ({ rows: parseDelimited(pasted), dateShift: 0 }))}
              >
                {t('import.check')}
              </IonButton>
            </div>
          </>
        )}

        {added !== null && (
          <EmptyState pose="thumbs-up" action={<IonButton routerLink="/owner/members">{t('import.see')}</IonButton>}>
            <strong>{t('import.added', { count: added })}</strong>
          </EmptyState>
        )}

        {loaded && checked && (
          <>
            {added === null && (
              <>
                <div className="card">
                  <p className="card-title import-source">{loaded.source}</p>
                  <div className="import-counts" aria-live="polite">
                    <div><strong>{checked.ready.length}</strong>{t('import.ready')}</div>
                    <div><strong>{checked.known}</strong>{t('import.known')}</div>
                    <div><strong>{checked.problems.length}</strong>{t('import.fix')}</div>
                  </div>
                  <IonButton expand="block" disabled={busy || !members || checked.ready.length === 0} onClick={save}>
                    {t('import.button', { count: checked.ready.length })}
                  </IonButton>
                  <IonButton expand="block" fill="clear" disabled={busy} onClick={reset}>{t('import.other')}</IonButton>
                </div>

                <h2 className="section-title">{t('import.columns')}</h2>
                <IonList inset>
                  {FIELDS.map((f) => (
                    <IonItem key={f}>
                      <IonSelect
                        label={t(`import.${f}`)} interface="action-sheet" value={loaded.columns[f]} cancelText={t('common.cancel')}
                        onIonChange={(e) => {
                          const columns = { ...loaded.columns, [f]: Number(e.detail.value) };
                          setLoaded({ ...loaded, columns, order: findDateOrder(loaded.sheet.rows, columns).order });
                        }}
                      >
                        <IonSelectOption value={-1}>{t('import.noColumn')}</IonSelectOption>
                        {Array.from({ length: width }, (_, c) => (
                          <IonSelectOption key={c} value={c}>
                            {loaded.titles[c] || t('import.column', { letter: letter(c) })}
                          </IonSelectOption>
                        ))}
                      </IonSelect>
                    </IonItem>
                  ))}
                </IonList>
                {checked.unsureDates && (
                  <div className="card">
                    <p className="card-title">{t('import.dateOrder')}</p>
                    <IonSegment value={loaded.order} onIonChange={(e) => setLoaded({ ...loaded, order: e.detail.value as DateOrder })}>
                      {(['dmy', 'mdy'] as const).map((o) => (
                        <IonSegmentButton key={o} value={o}><IonLabel>{t(`import.${o}`)}</IonLabel></IonSegmentButton>
                      ))}
                    </IonSegment>
                  </div>
                )}

                <h2 className="section-title">{t('import.preview')}</h2>
                {checked.ready.length === 0 ? (
                  <EmptyState>{t('import.noneReady')}</EmptyState>
                ) : (
                  <IonList inset className="import-preview">
                    {checked.ready.slice(0, PREVIEW).map((m) => (
                      <IonItem key={m.row}>
                        <IonLabel>
                          <h3>{m.name}</h3>
                          <p>{m.phone}</p>
                        </IonLabel>
                        <span slot="end">{m.ends ? formatDay(m.ends, i18n.language) : t('import.notPaid')}</span>
                      </IonItem>
                    ))}
                    {checked.ready.length > PREVIEW && (
                      <IonItem><IonLabel color="medium">{t('import.more', { count: checked.ready.length - PREVIEW })}</IonLabel></IonItem>
                    )}
                  </IonList>
                )}
              </>
            )}

            {checked.problems.length > 0 && (
              <>
                <h2 className="section-title">{t('import.problems')}</h2>
                <p className="muted pad import-hint">{t('import.problemsHint')}</p>
                <IonList inset>
                  {checked.problems.slice(0, MAX_PROBLEMS).map((m) => (
                    <IonItem key={m.row}>
                      <IonLabel className="ion-text-wrap">
                        <h3>{t('import.row', { row: m.row })}: {t(`import.${m.problem!}`)}</h3>
                        <p>{m.source}</p>
                      </IonLabel>
                    </IonItem>
                  ))}
                  {checked.problems.length > MAX_PROBLEMS && (
                    <IonItem><IonLabel color="medium">{t('import.more', { count: checked.problems.length - MAX_PROBLEMS })}</IonLabel></IonItem>
                  )}
                </IonList>
              </>
            )}
            {added !== null && <IonButton expand="block" fill="clear" onClick={reset}>{t('import.other')}</IonButton>}
          </>
        )}

        <p className="muted pad export-note">
          <IonIcon icon={info} aria-hidden="true" />
          {t('import.note')}
        </p>
      </IonContent>
    </IonPage>
  );
}
