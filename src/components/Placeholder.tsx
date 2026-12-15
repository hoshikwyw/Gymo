import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';

/** Temporary screen for tabs that are built in a later part. */
export default function Placeholder({ title }: { title: string }) {
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div className="empty">🚧 {title}</div>
      </IonContent>
    </IonPage>
  );
}
