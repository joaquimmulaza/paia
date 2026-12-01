// A avaliação de um pedido, no pedido (C14 «A tua avaliação», V09d «Avaliação recebida»).
import { useId } from 'react';
import type { OrderReview } from '@/features/orders/types';
import { formatDayTime } from '@/lib/format';
import { ratingText } from './text';

type OrderReviewCardProps = {
  title: string;
  review: OrderReview;
  now: Date;
  note?: string;
};

export function OrderReviewCard({ title, review, now, note }: OrderReviewCardProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="m-0 font-display text-label font-bold tracking-[0.08em] uppercase">
          {title}
        </h2>
        <span className="font-body text-small font-medium text-ink-muted">
          {formatDayTime(review.createdAt, now)}
        </span>
      </div>
      <strong className="font-display text-body font-bold">{ratingText(review.rating)}</strong>
      {review.comment && (
        <p className="m-0 font-body text-body wrap-break-word whitespace-pre-line">
          {review.comment}
        </p>
      )}
      {note && <p className="m-0 font-body text-small font-medium text-ink-muted">{note}</p>}
    </section>
  );
}
