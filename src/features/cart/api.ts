// Camada de dados do carrinho e do checkout. O stock e os preços são verificados na base;
// aqui só se chama, se converte e se traduz a falha.
import { exec, RpcError, rows, toIsoInstant } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { CartLine, DeliveryInput } from './types';

/** Os erros de um produto concreto: o ecrã relê o carrinho e nomeia o produto. */
export type CheckoutErrorCode = 'OUT_OF_STOCK' | 'PRODUCT_UNAVAILABLE' | 'PRICE_CHANGED';
const PRODUCT_CODES: readonly string[] = ['OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'PRICE_CHANGED'];

/**
 * Um erro de um produto do carrinho. `productId` vem do `detail` da base; no PRICE_CHANGED é
 * aproximado (Ruling 16): o produto da loja mudado mais recentemente, não necessariamente o
 * que mudou de preço. O ecrã relê o carrinho para nomear o produto certo.
 */
export class CheckoutError extends RpcError {
  declare readonly code: CheckoutErrorCode;
  readonly productId: string | null;

  constructor(error: RpcError) {
    super(error.message, error.code, error.detail);
    this.name = 'CheckoutError';
    this.productId = error.detail;
  }
}

type Request = Parameters<typeof exec>[0];

/** Como `exec`, com os textos do pedido; os erros de produto saem como `CheckoutError`. */
async function run(request: Request): Promise<unknown> {
  try {
    return await exec(request, 'order');
  } catch (e) {
    if (e instanceof RpcError && PRODUCT_CODES.includes(e.code)) throw new CheckoutError(e);
    throw e;
  }
}

interface CartRow {
  product_id: string;
  product_name: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  quantity: number;
  unit_price_kz: number | null;
  stock: number | null;
  main_image_path: string | null;
  available: boolean;
  added_at: string;
}

export async function getMyCart(): Promise<CartLine[]> {
  return rows<CartRow>(await run(() => supabase.rpc('get_my_cart'))).map((r) => ({
    productId: r.product_id,
    productName: r.product_name,
    storeId: r.store_id,
    storeName: r.store_name,
    storeSlug: r.store_slug,
    quantity: r.quantity,
    unitPriceKz: r.unit_price_kz ?? null,
    stock: r.stock ?? null,
    mainImagePath: r.main_image_path ?? null,
    available: r.available,
    addedAt: r.added_at,
  }));
}

/** Soma `quantity` (1 por omissão) à linha e devolve a quantidade que ficou. */
export async function addToCart(productId: string, quantity = 1): Promise<number> {
  const data = await run(() =>
    supabase.rpc('add_to_cart', { p_product_id: productId, p_quantity: quantity }),
  );
  return Number(data);
}

/** 0 apaga a linha; de 1 a 99 cria-a ou muda-a. */
export async function setCartQuantity(productId: string, quantity: number): Promise<void> {
  await run(() =>
    supabase.rpc('set_cart_quantity', { p_product_id: productId, p_quantity: quantity }),
  );
}

export async function removeFromCart(productId: string): Promise<void> {
  await run(() => supabase.rpc('remove_from_cart', { p_product_id: productId }));
}

/**
 * Cria um pedido por loja e devolve o id do grupo. O mesmo `requestId` devolve o mesmo grupo:
 * depois de uma falha de rede (código NETWORK), o ecrã repete com o mesmo.
 */
export async function createCheckout(
  requestId: string,
  deliveries: DeliveryInput[],
): Promise<string> {
  const p_deliveries = deliveries.map((d) => ({
    store_id: d.storeId,
    expected_total_kz: d.expectedTotalKz,
    mode: d.mode,
    building: d.building,
    room: d.room,
    meeting_point: d.meetingPoint,
    preferred_at: toIsoInstant(d.preferredAt),
    notes: d.notes,
  }));
  const data = await run(() =>
    supabase.rpc('create_checkout', { p_request_id: requestId, p_deliveries }),
  );
  return String(data);
}
