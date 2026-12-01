// Uma avaliação (C04b, C04c; e, sem «Denunciar», no pedido do vendedor). Sem nome de quem
// avaliou. «Denunciar» aparece com `reportable` e nunca na tua.
import type { Ref } from 'react';
import { ReportButton } from '@/features/reports/ReportButton';
import { reviewAgo } from './text';

type ReviewCardProps = {
  review: { rating: number; comment: string | null; createdAt: string };
  now: Date;
  /** O id da avaliação, para a denunciar; sem ele não há «Denunciar». */
  reportId?: string;
  isMine?: boolean;
  articleRef?: Ref<HTMLElement>;
};

export function ReviewCard({ review, now, reportId, isMine = false, articleRef }: ReviewCardProps) {
  const ago = reviewAgo(review.createdAt, now);
  return (
    <article
      ref={articleRef}
      tabIndex={-1}
      className="flex flex-col gap-1.5 rounded-lg border-2 border-ink bg-surface p-3.5 text-ink outline-hidden focus-visible:outline-solid focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[color:var(--focus-ring)]"
    >
      <div className="flex items-center justify-between gap-3">
        <strong className="font-display text-body font-bold">{review.rating} de 5</strong>
        <span className="font-body text-caption font-medium text-ink-muted">{ago}</span>
      </div>
      {review.comment && (
        <p className="m-0 font-body text-body wrap-break-word whitespace-pre-line">
          {review.comment}
        </p>
      )}
      {isMine ? (
        <span className="font-body text-caption font-medium text-ink-muted">A tua avaliação</span>
      ) : (
        reportId && (
          <ReportButton
            audience="review"
            kind="review"
            id={reportId}
            label="Denunciar"
            ariaLabel={`Denunciar a avaliação de ${ago}`}
            target={`«${review.comment ?? ''}» · ${review.rating} de 5`}
          />
        )
      )}
    </article>
  );
}
