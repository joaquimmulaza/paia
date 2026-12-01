import type { OrderCursor, Page } from '@/features/orders/types';

/** A avaliação de um pedido (K05, e o pedido do comprador e do vendedor). */
export interface Review {
  rating: number;
  comment: string | null;
  createdAt: string;
}

/** Uma avaliação na página da loja: só as visíveis com comentário, sem quem avaliou. */
export interface StoreReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  /** Verdadeiro só para quem a escreveu (esconde o seu «Denunciar»). */
  isMine: boolean;
}

export type ReviewCursor = OrderCursor;
export type ReviewPage = Page<StoreReview>;
