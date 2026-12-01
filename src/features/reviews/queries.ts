// Consultas e mutações das avaliações (TanStack Query).
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { catalogKeys } from '@/features/catalog/queries';
import { orderKeys } from '@/features/orders/queries';
import { createReview, listStoreReviews } from './api';
import type { ReviewCursor } from './types';

export const reviewKeys = {
  all: ['reviews'] as const,
  store: (slug: string) => ['reviews', 'store', slug] as const,
};

export function useStoreReviews(slug: string) {
  return useInfiniteQuery({
    queryKey: reviewKeys.store(slug),
    queryFn: ({ pageParam }) => listStoreReviews(slug, pageParam),
    initialPageParam: undefined as ReviewCursor | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

interface CreateReviewVars {
  orderId: string;
  storeSlug: string;
  rating: number;
  comment: string | null;
}

/** Publica e atualiza o pedido, as avaliações e a média da loja. */
export function useCreateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, rating, comment }: CreateReviewVars) =>
      createReview(orderId, rating, comment),
    onSettled: (_data, _error, { storeSlug }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: orderKeys.all }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.store(storeSlug) }),
        queryClient.invalidateQueries({ queryKey: catalogKeys.store(storeSlug) }),
      ]),
  });
}
