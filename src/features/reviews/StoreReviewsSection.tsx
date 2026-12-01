// Avaliações na página da loja (C04b): só quando há avaliações com comentário. As 2 mais
// recentes e «Ver todas». A média e o número ficam no cabeçalho da loja.
import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useNow } from '@/lib/use-now';
import { useStoreReviews } from './queries';
import { ReviewCard } from './ReviewCard';

type StoreReviewsSectionProps = {
  slug: string;
  rating: { avg: number; count: number } | null;
};

export function StoreReviewsSection({ slug, rating }: StoreReviewsSectionProps) {
  if (!rating || rating.count === 0) return null;
  return <Latest slug={slug} />;
}

function Latest({ slug }: { slug: string }) {
  const id = useId();
  const now = useNow(60_000);
  const query = useStoreReviews(slug);
  const items = query.data?.pages[0]?.items.slice(0, 2) ?? [];
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2
          id={id}
          className="m-0 font-display text-label font-bold tracking-[0.08em] text-ink uppercase"
        >
          Avaliações
        </h2>
        <Button asChild variant="link" size="sm">
          <Link to={`/loja/${slug}/avaliacoes`}>Ver todas</Link>
        </Button>
      </div>
      {items.map((r) => (
        <ReviewCard key={r.id} review={r} now={now} reportId={r.id} isMine={r.isMine} />
      ))}
    </section>
  );
}
