import {
  IonBadge, IonButton, IonChip, IonContent, IonHeader, IonIcon, IonInput, IonLabel, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { chatbubbleOutline, heart, heartOutline, send, trashOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LeaderboardCard from '../../components/Leaderboard';
import PostModal from '../../components/PostModal';
import { EmptyState } from '../../components/Mascot';
import { KIND_ICONS, POST_KINDS } from '../../lib/postKinds';
import { api } from '../../data/api';
import { useGymUsers, usePosts } from '../../data/queries';
import type { Post, PostKind, Role } from '../../data/types';
import { timeAgo } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';
import i18n from '../../i18n';

type Author = { id: string; name: string; role: Role };

/** The gym's private feed. Members and the owner see the same posts; the owner can remove any post or comment. */
export default function Community() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: posts = [] } = usePosts();
  const { data: users = [] } = useGymUsers();
  const [filter, setFilter] = useState<PostKind | null>(null);
  const [composing, setComposing] = useState(false);
  const me = useSession();

  const shown = posts.filter((p) => !filter || p.kind === filter);
  const authorOf = (id: string): Author => users.find((u) => u.id === id) ?? { id, name: '—', role: 'member' };
  const myName = users.find((u) => u.id === me.userId)?.name ?? '';

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{t('community.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>

        <button type="button" className="card composer" onClick={() => setComposing(true)}>
          <span className="avatar-sm">{myName.slice(0, 1)}</span>
          <span className="muted">{t('community.whatsUp')}</span>
        </button>

        <LeaderboardCard />

        <div className="chips pad">
          <IonChip color={!filter ? 'primary' : 'medium'} outline={!!filter} onClick={() => setFilter(null)}>
            {t('community.filterAll')}
          </IonChip>
          {POST_KINDS.map((k) => (
            <IonChip key={k} color={filter === k ? 'primary' : 'medium'} outline={filter !== k} onClick={() => setFilter(k)}>
              <IonIcon icon={KIND_ICONS[k]} aria-hidden="true" />
              <IonLabel>{t(`kind.${k}`)}</IonLabel>
            </IonChip>
          ))}
        </div>

        {shown.length === 0 && <EmptyState>{t('community.noPosts')}</EmptyState>}
        {shown.map((p) => (
          <PostCard key={p.id} post={p} authorOf={authorOf} />
        ))}
        <div style={{ height: 24 }} />
        <PostModal isOpen={composing} onClose={() => setComposing(false)} />
      </IonContent>
    </IonPage>
  );
}

function PostCard({ post, authorOf }: { post: Post; authorOf: (id: string) => Author }) {
  const { t } = useTranslation();
  const { userId, role } = useSession();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const author = authorOf(post.authorId);
  const liked = post.likes.includes(userId!);
  const canModerate = role === 'owner';

  const like = () =>
    run(() => api.toggleLike(post.id, userId!), {
      loading: 'toast.working',
      success: () => i18n.t(liked ? 'toast.unliked' : 'toast.liked'),
    });

  const sendComment = async () => {
    if (!comment.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const ok = await run(() => api.addComment(post.id, userId!, comment), { loading: 'toast.saving', success: 'toast.commented' });
    if (ok) setComment('');
  };

  const confirm = (header: string, action: () => void) =>
    presentAlert({
      header,
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('common.delete'), role: 'destructive', handler: action },
      ],
    });

  return (
    <article className="card post">
      <header className="row">
        <span className="avatar-sm">{author.name.slice(0, 1)}</span>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <strong>{author.name}</strong>
            {author.role === 'owner' && <IonBadge color="secondary">{t('community.coach')}</IonBadge>}
            {author.role === 'staff' && <IonBadge color="tertiary">{t('auth.staff')}</IonBadge>}
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            {timeAgo(post.createdAt)} · <IonIcon className="inline-icon" icon={KIND_ICONS[post.kind]} aria-hidden="true" />
            {t(`kind.${post.kind}`)}
          </div>
        </div>
        <span className="spacer" />
        {(post.authorId === userId || canModerate) && (
          <IonButton fill="clear" color="medium" size="small" aria-label={t('community.deletePost')}
            onClick={() => confirm(t('community.deletePost'), () => void run(() => api.deletePost(post.id), { success: 'toast.postDeleted' }))}>
            <IonIcon slot="icon-only" icon={trashOutline} />
          </IonButton>
        )}
      </header>

      {post.text && <p className="post-text">{post.text}</p>}
      {post.photo && <img className="post-photo" src={post.photo} alt="" loading="lazy" />}

      <div className="row post-actions">
        <IonButton fill="clear" size="small" color={liked ? 'danger' : 'medium'} disabled={busy} onClick={like}
          aria-label={t('community.like')} aria-pressed={liked}>
          <IonIcon slot="start" icon={liked ? heart : heartOutline} />
          {t('community.likes', { count: post.likes.length })}
        </IonButton>
        <IonButton fill="clear" size="small" color="medium" onClick={() => setOpen(!open)} aria-expanded={open}>
          <IonIcon slot="start" icon={chatbubbleOutline} />
          {t('community.commentsCount', { count: post.comments.length })}
        </IonButton>
      </div>

      {open && (
        <div className="comments">
          {post.comments.map((c) => (
            <div className="comment" key={c.id}>
              <span className="avatar-xs">{authorOf(c.authorId).name.slice(0, 1)}</span>
              <div className="comment-bubble">
                <strong>{authorOf(c.authorId).name}</strong> {c.text}
                <div className="muted" style={{ fontSize: 11 }}>{timeAgo(c.createdAt)}</div>
              </div>
              {(c.authorId === userId || canModerate) && (
                <IonButton fill="clear" color="medium" size="small" aria-label={t('community.deleteComment')}
                  onClick={() => confirm(t('community.deleteComment'), () => void run(() => api.deleteComment(post.id, c.id), { success: 'toast.commentDeleted' }))}>
                  <IonIcon slot="icon-only" icon={trashOutline} />
                </IonButton>
              )}
            </div>
          ))}
          <div className="row">
            <IonInput
              className="comment-input"
              aria-label={t('community.writeComment')}
              placeholder={t('community.writeComment')}
              value={comment}
              enterkeyhint="send"
              onIonInput={(e) => setComment(String(e.detail.value ?? ''))}
              onKeyDown={(e) => e.key === 'Enter' && void sendComment()}
            />
            <IonButton fill="clear" disabled={busy} aria-label={t('community.send')} onClick={sendComment}>
              <IonIcon slot="icon-only" icon={send} />
            </IonButton>
          </div>
        </div>
      )}
    </article>
  );
}
