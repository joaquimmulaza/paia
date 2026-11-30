// Textos do carrinho que dependem do produto (folha X03).
import { MESSAGES } from '@/lib/errors';
import type { CheckoutErrorCode } from './api';

/** O texto de um erro de produto, com o nome quando o ecrã o sabe. */
export function productErrorText(code: CheckoutErrorCode, name?: string): string {
  switch (code) {
    case 'OUT_OF_STOCK':
      return MESSAGES.outOfStock(name);
    case 'PRICE_CHANGED':
      return MESSAGES.priceChanged(name);
    case 'PRODUCT_UNAVAILABLE':
      return name ? `${name} já não está à venda.` : MESSAGES.productUnavailable;
  }
}

/** «Só há 1 disponível.» / «Só há 3 disponíveis.» */
export const onlyLeft = (n: number) =>
  n === 1 ? 'Só há 1 disponível.' : `Só há ${n} disponíveis.`;

export const ADDED_TO_CART = 'Adicionado ao carrinho.';
