import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import {
  addToCart,
  CheckoutError,
  createCheckout,
  getMyCart,
  removeFromCart,
  setCartQuantity,
} from '@/features/cart/api';
import type { DeliveryInput } from '@/features/cart/types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const ok = (data: unknown) => ({ data, error: null });
const fail = (message: string, details: string | null = null) => ({
  data: null,
  error: { message, code: 'P0001', details },
});

beforeEach(() => vi.resetAllMocks());

describe('getMyCart', () => {
  it('converte as linhas; uma indisponível vem sem preço, stock nem foto', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          product_id: 'p1',
          product_name: 'Bolo',
          store_id: 's1',
          store_name: 'Doces',
          store_slug: 'doces',
          quantity: 2,
          unit_price_kz: 500,
          stock: 4,
          main_image_path: 'products/s1/p1/a.webp',
          available: true,
          added_at: '2026-11-28T09:00:00+00:00',
        },
        {
          product_id: 'p2',
          product_name: 'Sumo',
          store_id: 's1',
          store_name: 'Doces',
          store_slug: 'doces',
          quantity: 1,
          unit_price_kz: null,
          stock: null,
          main_image_path: null,
          available: false,
          added_at: '2026-11-28T09:01:00+00:00',
        },
      ]),
    );
    const lines = await getMyCart();
    expect(mocks.rpc).toHaveBeenCalledWith('get_my_cart');
    expect(lines).toEqual([
      {
        productId: 'p1',
        productName: 'Bolo',
        storeId: 's1',
        storeName: 'Doces',
        storeSlug: 'doces',
        quantity: 2,
        unitPriceKz: 500,
        stock: 4,
        mainImagePath: 'products/s1/p1/a.webp',
        available: true,
        addedAt: '2026-11-28T09:00:00+00:00',
      },
      {
        productId: 'p2',
        productName: 'Sumo',
        storeId: 's1',
        storeName: 'Doces',
        storeSlug: 'doces',
        quantity: 1,
        unitPriceKz: null,
        stock: null,
        mainImagePath: null,
        available: false,
        addedAt: '2026-11-28T09:01:00+00:00',
      },
    ]);
  });
});

describe('mudar o carrinho', () => {
  it('addToCart junta 1 por omissão e devolve a quantidade da linha', async () => {
    mocks.rpc.mockResolvedValue(ok(3));
    expect(await addToCart('p1')).toBe(3);
    expect(mocks.rpc).toHaveBeenCalledWith('add_to_cart', { p_product_id: 'p1', p_quantity: 1 });
  });

  it('setCartQuantity e removeFromCart chamam as suas funções', async () => {
    mocks.rpc.mockResolvedValue(ok(null));
    await setCartQuantity('p1', 5);
    await removeFromCart('p2');
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'set_cart_quantity', {
      p_product_id: 'p1',
      p_quantity: 5,
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'remove_from_cart', { p_product_id: 'p2' });
  });

  it('OUT_OF_STOCK ao juntar dá CheckoutError com o produto', async () => {
    mocks.rpc.mockResolvedValue(fail('OUT_OF_STOCK', 'p1'));
    const err = await addToCart('p1', 2).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CheckoutError);
    expect(err).toMatchObject({ code: 'OUT_OF_STOCK', productId: 'p1' });
  });

  it('CART_FULL tem o texto da X03', async () => {
    mocks.rpc.mockResolvedValue(fail('CART_FULL'));
    await expect(addToCart('p1')).rejects.toThrow(
      'O carrinho já tem 50 produtos. Envia ou remove alguns antes de juntar mais.',
    );
  });
});

const delivery: DeliveryInput = {
  storeId: 's1',
  expectedTotalKz: 1500,
  mode: 'classroom',
  building: 'Bloco B',
  room: '12',
  meetingPoint: null,
  preferredAt: '2026-11-28T10:00:00+01:00',
  notes: 'Toca à porta',
};

describe('createCheckout', () => {
  it('envia uma entrega por loja em snake_case, com a hora em toISOString', async () => {
    mocks.rpc.mockResolvedValue(ok('g1'));
    expect(
      await createCheckout('r1', [delivery, { ...delivery, storeId: 's2', preferredAt: null }]),
    ).toBe('g1');
    expect(mocks.rpc).toHaveBeenCalledWith('create_checkout', {
      p_request_id: 'r1',
      p_deliveries: [
        {
          store_id: 's1',
          expected_total_kz: 1500,
          mode: 'classroom',
          building: 'Bloco B',
          room: '12',
          meeting_point: null,
          preferred_at: '2026-11-28T09:00:00.000Z',
          notes: 'Toca à porta',
        },
        {
          store_id: 's2',
          expected_total_kz: 1500,
          mode: 'classroom',
          building: 'Bloco B',
          room: '12',
          meeting_point: null,
          preferred_at: null,
          notes: 'Toca à porta',
        },
      ],
    });
  });

  it('uma hora sem fuso explícito não é enviada (seria lida noutro fuso)', async () => {
    const err = await createCheckout('r1', [
      { ...delivery, preferredAt: '2026-11-28T10:00' },
    ]).catch((e: unknown) => e);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ code: 'INVALID_TIME', message: MESSAGES.invalidTime });
  });

  it.each(['PRICE_CHANGED', 'OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE'] as const)(
    '%s com detail dá CheckoutError com o código e o produto',
    async (code) => {
      mocks.rpc.mockResolvedValue(fail(code, 'p9'));
      const err = await createCheckout('r1', [delivery]).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(CheckoutError);
      expect(err).toBeInstanceOf(RpcError);
      expect(err).toMatchObject({ code, productId: 'p9' });
    },
  );

  it('PRICE_CHANGED sem nome tem o texto genérico do preço', async () => {
    mocks.rpc.mockResolvedValue(fail('PRICE_CHANGED', 'p9'));
    await expect(createCheckout('r1', [delivery])).rejects.toThrow(
      'Um preço mudou. Revê o total e envia outra vez.',
    );
  });

  it('os outros erros de negócio não são CheckoutError', async () => {
    mocks.rpc.mockResolvedValue(fail('RATE_LIMITED'));
    const err = await createCheckout('r1', [delivery]).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(CheckoutError);
    expect(err).toMatchObject({
      code: 'RATE_LIMITED',
      message: 'Fizeste muitos pedidos na última hora. Espera um pouco e tenta outra vez.',
    });
  });

  it('um erro desconhecido dá o texto genérico', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'value too long for type integer', code: '22003' },
    });
    await expect(createCheckout('r1', [delivery])).rejects.toThrow(MESSAGES.generic);
  });

  it('uma falha de rede dá o texto genérico (o ecrã repete com o mesmo request_id)', async () => {
    mocks.rpc.mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await createCheckout('r1', [delivery]).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'NETWORK', message: MESSAGES.generic });
  });
});
