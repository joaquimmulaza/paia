import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ordersApi = vi.hoisted(() => ({ markReady: vi.fn(), agreeLocation: vi.fn() }));
vi.mock('@/features/orders/api', () => ordersApi);
const cartApi = vi.hoisted(() => ({ createCheckout: vi.fn(), addToCart: vi.fn() }));
vi.mock('@/features/cart/api', () => cartApi);

import { useAddToCart, useCreateCheckout } from '@/features/cart/queries';
import { orderKeys, useAgreeLocation, useMarkReady } from '@/features/orders/queries';

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const invalidated = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey);

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
});

describe('chaves', () => {
  it('as do plano', () => {
    expect(orderKeys.mine('active')).toEqual(['orders', 'mine', 'active']);
    expect(orderKeys.myOrder('ABC234')).toEqual(['orders', 'mine', 'detail', 'ABC234']);
    expect(orderKeys.store('new')).toEqual(['orders', 'store', 'new']);
    expect(orderKeys.storeOrder('ABC234')).toEqual(['orders', 'store', 'detail', 'ABC234']);
    expect(orderKeys.storeCounts()).toEqual(['orders', 'store', 'counts']);
    expect(orderKeys.needsAction()).toEqual(['orders', 'mine', 'needs-action']);
  });
});

describe('mutações dos pedidos', () => {
  it('invalidam os pedidos e as notificações, também quando falham', async () => {
    ordersApi.markReady.mockRejectedValue(new Error('x'));
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useMarkReady(), { wrapper });
    await act(() => result.current.mutateAsync('o1').catch(() => undefined));
    expect(ordersApi.markReady).toHaveBeenCalledWith('o1');
    expect(invalidated(spy)).toEqual(expect.arrayContaining([['orders'], ['notifications']]));
  });

  it('passam o id esperado da proposta', async () => {
    ordersApi.agreeLocation.mockResolvedValue(undefined);
    const { result } = renderHook(() => useAgreeLocation(), { wrapper });
    await act(() => result.current.mutateAsync({ orderId: 'o1', expectedProposalId: 12 }));
    expect(ordersApi.agreeLocation).toHaveBeenCalledWith('o1', 12);
  });
});

describe('mutações do carrinho', () => {
  it('o checkout invalida o carrinho, os pedidos e o catálogo', async () => {
    cartApi.createCheckout.mockResolvedValue('g1');
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useCreateCheckout(), { wrapper });
    await act(() => result.current.mutateAsync({ requestId: 'r1', deliveries: [] }));
    expect(cartApi.createCheckout).toHaveBeenCalledWith('r1', []);
    expect(invalidated(spy)).toEqual(expect.arrayContaining([['cart'], ['orders'], ['catalog']]));
  });

  it('juntar ao carrinho invalida só o carrinho', async () => {
    cartApi.addToCart.mockResolvedValue(1);
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useAddToCart(), { wrapper });
    await act(() => result.current.mutateAsync({ productId: 'p1' }));
    expect(cartApi.addToCart).toHaveBeenCalledWith('p1', undefined);
    expect(invalidated(spy)).toEqual([['cart']]);
  });
});
