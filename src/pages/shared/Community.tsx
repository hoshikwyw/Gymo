import {
  IonBadge, IonButton, IonChip, IonContent, IonIcon, IonInput, IonLabel, IonPage, IonRefresher, IonRefresherContent, useIonAlert,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LeaderboardCard from '../../components/Leaderboard';
import PostModal from '../../components/PostModal';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { KIND_ICONS, POST_KINDS } from '../../lib/postKinds';
import { api } from '../../data/api';
import { useGymUsers, usePosts } from '../../data/queries';
import type { Post, PostKind, Role } from '../../data/types';
import { timeAgo } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';
import i18n from '../../i18n';
import UserAvatar from '../../components/UserAvatar';
import { arrowUp, heart, heartFilled, reply, trash } from '../../lib/icons';

type Author = { id: string; name: string; role: Role };

/** The gym's private feed. Members and the owner see the same posts; the owner can remove any post or comment. */
export default function Community() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: posts = [], isPending, isError, refetch } = usePosts();
  const { data: users = [] } = useGymUsers();
  const [filter, setFilter] = useState<PostKind | null>(null);
  const [composing, setComposing] = useState(false);
  const me = useSession();

  const shown = posts.filter((p) => !filter || p.kind === filter);
  const authorOf = (id: string): Author => users.find((u) => u.id === id) ?? { id, name: '—', role: 'member' };

  return (
    <IonPage>
      <TabHeader title={t('community.title')} />
      <IonContent fullscreen>
        <LargeTitle title={t('community.title')} />
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>

        <button type="button" className="card composer" onClick={() => setComposing(true)}>
          <UserAvatar id={me.userId ?? ''} />
          <span className="muted">{t('community.whatsUp')}</span>
        </button>

        <LeaderboardCard />

        <div className="chips chips-scroll">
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

        {isPending && <LoadingState />}
        {isError && <ErrorState onRetry={() => void refetch()} />}
        {!isPending && !isError && shown.length === 0 && (
          <EmptyState pose="thumbs-up" action={<IonButton onClick={() => setComposing(true)}>{t('community.newPost')}</IonButton>}>
            {t('community.noPosts')}
          </EmptyState>
        )}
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
        <UserAvatar id={post.authorId} />
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <strong>{author.name}</strong>
            {author.role === 'owner' && <IonBadge color="secondary">{t('community.coach')}</IonBadge>}
            {author.role === 'staff' && <IonBadge color="tertiary">{t('auth.staff')}</IonBadge>}
          </div>
          <div className="muted post-meta">
            {timeAgo(post.createdAt)} · <IonIcon className="inline-icon" icon={KIND_ICONS[post.kind]} aria-hidden="true" />
            {t(`kind.${post.kind}`)}
          </div>
        </div>
        <span className="spacer" />
        {(post.authorId === userId || canModerate) && (
          <IonButton fill="clear" color="medium" size="small" aria-label={t('community.deletePost')}
            onClick={() => confirm(t('community.deletePost'), () => void run(() => api.deletePost(post.id), { success: 'toast.postDeleted' }))}>
            <IonIcon slot="icon-only" icon={trash} />
          </IonButton>
        )}
      </header>

      {post.text && <p className="post-text">{post.text}</p>}
      {post.photo && <img className="post-photo" src={post.photo} alt={t('community.photoBy', { name: author.name })} loading="lazy" />}

      <div className="row post-actions">
        <IonButton fill="clear" size="small" color={liked ? 'danger' : 'medium'} disabled={busy} onClick={like}
          aria-pressed={liked}>
          <IonIcon slot="start" icon={liked ? heartFilled : heart} />
          {t('community.likes', { count: post.likes.length })}
        </IonButton>
        <IonButton fill="clear" size="small" color="medium" onClick={() => setOpen(!open)} aria-expanded={open}>
          <IonIcon slot="start" icon={reply} />
          {t('community.commentsCount', { count: post.comments.length })}
        </IonButton>
      </div>

      {open && (
        <div className="comments">
          {post.comments.map((c) => (
            <div className="comment" key={c.id}>
              <UserAvatar id={c.authorId} size={28} />
              <div className="comment-bubble">
                <strong>{authorOf(c.authorId).name}</strong> {c.text}
                <div className="muted comment-time">{timeAgo(c.createdAt)}</div>
              </div>
              {(c.authorId === userId || canModerate) && (
                <IonButton fill="clear" color="medium" size="small" aria-label={t('community.deleteComment')}
                  onClick={() => confirm(t('community.deleteComment'), () => void run(() => api.deleteComment(post.id, c.id), { success: 'toast.commentDeleted' }))}>
                  <IonIcon slot="icon-only" icon={trash} />
                </IonButton>
              )}
            </div>
          ))}
          <div className="row comment-form">
            <IonInput
              className="comment-input"
              aria-label={t('community.writeComment')}
              placeholder={t('community.writeComment')}
              value={comment}
              enterkeyhint="send"
              onIonInput={(e) => setComment(String(e.detail.value ?? ''))}
              onKeyDown={(e) => e.key === 'Enter' && void sendComment()}
            />
            <IonButton className="send-button" disabled={busy} aria-label={t('community.send')} onClick={sendComment}>
              <IonIcon slot="icon-only" icon={arrowUp} />
            </IonButton>
          </div>
        </div>
      )}
    </article>
  );
}
