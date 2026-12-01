// Todas as avaliações de uma loja (C04c): 20 de cada vez, da mais recente. «Carregar mais» leva
// o foco à primeira avaliação nova.
import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { BackButton } from '@/features/catalog/components/BackButton';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { LoadError } from '@/features/catalog/components/LoadError';
import { isNotFound, NotFoundState } from '@/features/catalog/components/NotFoundState';
import { formatRating, ratingCount } from '@/features/catalog/components/store-text';
import { useStore } from '@/features/catalog/queries';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { useStoreReviews } from './queries';
import { ReviewCard } from './ReviewCard';

export function StoreReviewsPage() {
  const { slug = '' } = useParams();
  const store = useStore(slug);
  const query = useStoreReviews(slug);
  const now = useNow(60_000);
  useDocumentTitle('Avaliações');

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const focusIndex = useRef<number | null>(null);
  const articles = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const i = focusIndex.current;
    if (i !== null && items.length > i) {
      focusIndex.current = null;
      articles.current[i]?.focus();
    }
  }, [items.length]);

  const notFound =
    (store.isError && isNotFound(store.error)) || (query.isError && isNotFound(query.error));
  const rating = store.data?.rating;

  return (
    <PageShell header={<AppHeader start={<BackButton />} title="Avaliações" />} className="gap-3">
      {notFound ? (
        <NotFoundState text="Esta loja não existe ou já não está disponível." />
      ) : (
        <>
          {store.data && (
            <p className="m-0 font-body text-caption font-medium text-ink">
              <strong>{store.data.name}</strong>
              {rating && rating.count > 0 && (
                <>
                  {' '}
                  · {formatRating(rating.avg)} · {ratingCount(rating.count)}
                </>
              )}
            </p>
          )}
          {query.isPending && (
            <CatalogSkeleton
              variant="section"
              label="A carregar avaliações…"
              onRetry={() => void query.refetch()}
            />
          )}
          {query.isError && !query.data && (
            <LoadError
              error={query.error}
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          )}
          {query.data && items.length === 0 && (
            <p className="m-0 font-body text-body text-ink-muted">
              Ainda não há comentários nesta loja.
            </p>
          )}
          {items.map((r, i) => (
            <ReviewCard
              key={r.id}
              review={r}
              now={now}
              reportId={r.id}
              isMine={r.isMine}
              articleRef={(el) => {
                articles.current[i] = el;
              }}
            />
          ))}
          {query.hasNextPage && !query.isFetchNextPageError && (
            <Button
              variant="secondary"
              className="w-full"
              loading={query.isFetchingNextPage}
              onClick={() => {
                focusIndex.current = items.length;
                void query.fetchNextPage();
              }}
            >
              Carregar mais
            </Button>
          )}
          {query.isFetchNextPageError && (
            <LoadError
              error={query.error}
              retrying={query.isFetchingNextPage}
              onRetry={() => void query.fetchNextPage()}
            />
          )}
        </>
      )}
    </PageShell>
  );
}
