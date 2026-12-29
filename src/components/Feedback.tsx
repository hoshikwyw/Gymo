import { useTranslation } from 'react-i18next';
import type { Feedback } from '../data/types';
import { timeAgo } from '../lib/dates';

const STAR = 'M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z';

/** One star, filled or outlined. */
function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`star${on ? ' on' : ''}`}>
      <path d={STAR} fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Stars to show: "★★★★☆" with the count read out. */
export function Stars({ value }: { value: number }) {
  const { t } = useTranslation();
  return (
    <span className="stars" role="img" aria-label={t('feedback.stars', { count: value })}>
      {[1, 2, 3, 4, 5].map((s) => <Star key={s} on={s <= value} />)}
    </span>
  );
}

/** Five big stars to tap; tapping the chosen star again clears it. */
export function StarPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useTranslation();
  return (
    <div className="star-picker" role="radiogroup" aria-label={t('feedback.rating')}>
      {[1, 2, 3, 4, 5].map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} aria-label={t('feedback.stars', { count: s })}
          data-testid={`star-${s}`} onClick={() => onChange(value === s ? null : s)}>
          <Star on={value !== null && s <= value} />
        </button>
      ))}
    </div>
  );
}

/** One piece of feedback: kind, stars, words, who (for the owner) and the answer. */
export function FeedbackCard({ item, owner, children }: { item: Feedback; owner?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className={`card feedback-card ${item.kind}`} data-testid="feedback-card">
      <div className="row feedback-head">
        <span className={`feedback-kind ${item.kind}`}>{t(`feedback.kinds.${item.kind}`)}</span>
        {item.rating !== null && <Stars value={item.rating} />}
        <span className="spacer" />
        <span className="muted feedback-when">{timeAgo(item.createdAt)}</span>
      </div>
      {item.text && <p className="feedback-text">{item.text}</p>}
      <p className="muted feedback-who">
        {owner ? item.memberName ?? t('feedback.anonymousName') : item.anonymous ? t('feedback.withoutName') : ''}
      </p>
      {item.reply ? (
        <div className="feedback-reply">
          <strong>{t(owner ? 'feedback.yourReply' : 'feedback.reply')}</strong>
          <p>{item.reply}</p>
        </div>
      ) : !owner && <p className="muted">{t('feedback.noReply')}</p>}
      {children}
    </div>
  );
}
