import type { CartLine } from '@/features/cart/types';

export const ANA = { storeId: 's-ana', storeName: 'Doces da Ana', storeSlug: 'doces-da-ana' };
export const BLOCO = {
  storeId: 's-bloco',
  storeName: 'Salgados do Bloco',
  storeSlug: 'salgados-do-bloco',
};

export function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    productId: 'p-bolo',
    productName: 'Fatia de bolo de chocolate',
    ...ANA,
    quantity: 2,
    unitPriceKz: 1500,
    stock: 8,
    mainImagePath: null,
    available: true,
    addedAt: '2026-11-30T09:00:00.000000+00:00',
    ...overrides,
  };
}

/** O carrinho do C07: duas lojas, três linhas. */
export function twoStoreCart(): CartLine[] {
  return [
    line(),
    line({ productId: 'p-brig', productName: 'Brigadeiros (6)', quantity: 1, unitPriceKz: 1200 }),
    line({
      productId: 'p-past',
      productName: 'Pastéis de carne (3)',
      ...BLOCO,
      quantity: 1,
      unitPriceKz: 500,
      stock: 1,
    }),
  ];
}
