import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import {
  countUnreadNotifications,
  listMyNotifications,
  markNotificationsRead,
} from '@/features/notifications/api';

const ok = (data: unknown) => ({ data, error: null });

beforeEach(() => vi.resetAllMocks());

const row = (i: number) => ({
  id: `n${i}`,
  type: 'order_new',
  order_id: 'o1',
  order_code: 'ABC234',
  store_id: null,
  store_name: 'Doces',
  store_slug: 'doces',
  for_seller: true,
  buyer_display_name: 'Lia M.',
  read_at: null,
  created_at: `2026-11-28T09:00:${String(i).padStart(2, '0')}+00:00`,
});

describe('listMyNotifications', () => {
  it('converte para camelCase e pagina por cursor', async () => {
    mocks.rpc.mockResolvedValue(ok(Array.from({ length: 21 }, (_, i) => row(i))));
    const page = await listMyNotifications();
    expect(mocks.rpc).toHaveBeenCalledWith('list_my_notifications', { p_limit: 21 });
    expect(page.items).toHaveLength(20);
    expect(page.items[0]).toEqual({
      id: 'n0',
      type: 'order_new',
      orderId: 'o1',
      orderCode: 'ABC234',
      storeId: null,
      storeName: 'Doces',
      storeSlug: 'doces',
      forSeller: true,
      buyerDisplayName: 'Lia M.',
      productId: null,
      productName: null,
      orderCancelledBy: null,
      readAt: null,
      createdAt: '2026-11-28T09:00:00+00:00',
    });
    expect(page.next).toEqual({ createdAt: page.items[19]!.createdAt, id: 'n19' });
  });
});

describe('contador e marcar como lidas', () => {
  it('countUnreadNotifications', async () => {
    mocks.rpc.mockResolvedValue(ok(4));
    expect(await countUnreadNotifications()).toBe(4);
  });

  it('null marca todas (sem p_ids)', async () => {
    mocks.rpc.mockResolvedValue(ok(7));
    expect(await markNotificationsRead(null)).toBe(7);
    expect(mocks.rpc).toHaveBeenCalledWith('mark_notifications_read', {});
  });

  it('mais de 200 ids vão em lotes de 200 (o limite da base)', async () => {
    mocks.rpc.mockResolvedValueOnce(ok(200)).mockResolvedValueOnce(ok(1));
    const ids = Array.from({ length: 201 }, (_, i) => `n${i}`);
    expect(await markNotificationsRead(ids)).toBe(201);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'mark_notifications_read', {
      p_ids: ids.slice(0, 200),
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'mark_notifications_read', {
      p_ids: ids.slice(200),
    });
  });

  it('uma lista vazia não pede nada', async () => {
    expect(await markNotificationsRead([])).toBe(0);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
