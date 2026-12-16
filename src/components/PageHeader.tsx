import { IonHeader, IonTitle, IonToolbar } from '@ionic/react';

/**
 * iOS large titles for tab screens. Use both: `TabHeader` above `IonContent fullscreen`, and
 * `LargeTitle` as the content's first child. The big title scrolls up and hands over to the
 * small one in the glass bar, as in iOS. Extra toolbars (a segmented control, search) go in
 * `LargeTitle` and scroll away with it.
 */
export function TabHeader({ title }: { title: string }) {
  return (
    <IonHeader translucent>
      <IonToolbar>
        <IonTitle>{title}</IonTitle>
      </IonToolbar>
    </IonHeader>
  );
}

export function LargeTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <IonHeader collapse="condense">
      <IonToolbar>
        <IonTitle size="large">{title}</IonTitle>
      </IonToolbar>
      {children}
    </IonHeader>
  );
}
