// Camada de dados das avaliações. A segurança está na base (create_review só aceita o comprador
// de um pedido concluído; list_store_reviews nunca devolve quem avaliou).
import { MESSAGES } from '@/lib/errors';
import { exec, rows, RpcError, UNKNOWN } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { Review, ReviewCursor, ReviewPage, StoreReview } from './types';

export const REVIEWS_PAGE_SIZE = 20;

interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

/** Publica a avaliação de um pedido concluído. Um comentário só com espaços vai como `null`. */
export async function createReview(
  orderId: string,
  rating: number,
  comment: string | null,
): Promise<Review> {
  const data = await exec(() =>
    supabase.rpc('create_review', {
      p_order_id: orderId,
      p_rating: rating,
      p_comment: comment?.trim() ? comment : undefined,
    }),
  );
  const row = rows<ReviewRow>(data)[0];
  if (!row) throw new RpcError(MESSAGES.generic, UNKNOWN);
  return { rating: row.rating, comment: row.comment ?? null, createdAt: row.created_at };
}

interface StoreReviewRow extends ReviewRow {
  comment: string;
  is_mine: boolean;
}

/** As avaliações com comentário de uma loja, da mais recente, 20 de cada vez. */
export async function listStoreReviews(slug: string, cursor?: ReviewCursor): Promise<ReviewPage> {
  const data = await exec(() =>
    supabase.rpc('list_store_reviews', {
      p_slug: slug,
      p_limit: REVIEWS_PAGE_SIZE + 1,
      ...(cursor ? { p_cursor_at: cursor.createdAt, p_cursor_id: cursor.id } : {}),
    }),
  );
  const all = rows<StoreReviewRow>(data);
  const items: StoreReview[] = all.slice(0, REVIEWS_PAGE_SIZE).map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.created_at,
    isMine: r.is_mine,
  }));
  const last = items[items.length - 1];
  return {
    items,
    next:
      last && all.length > REVIEWS_PAGE_SIZE ? { createdAt: last.createdAt, id: last.id } : null,
  };
}
