// Tipos do carrinho e do checkout, em camelCase.
import type { DeliveryMode } from '@/features/orders/types';

/** Uma linha de `get_my_cart`. Indisponível: sem preço, stock nem foto (Ruling 12). */
export interface CartLine {
  productId: string;
  productName: string;
  storeId: string;
  storeName: string;
  storeSlug: string;
  quantity: number;
  unitPriceKz: number | null;
  stock: number | null;
  mainImagePath: string | null;
  available: boolean;
  addedAt: string;
}

/** A entrega de uma loja no checkout (um objeto por loja do carrinho). */
export interface DeliveryInput {
  storeId: string;
  /** O total que o comprador viu para esta loja; se mudou, a base dá PRICE_CHANGED. */
  expectedTotalKz: number;
  mode: DeliveryMode;
  building: string | null;
  room: string | null;
  meetingPoint: string | null;
  /** ISO com fuso (de `timeOptions`/`customTimeToIso`); `null` = «O mais cedo possível». */
  preferredAt: string | null;
  notes: string | null;
}
