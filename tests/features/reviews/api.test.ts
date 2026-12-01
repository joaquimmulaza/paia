import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import { createReview, listStoreReviews, REVIEWS_PAGE_SIZE } from '@/features/reviews/api';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const ok = (data: unknown) => ({ data, error: null });
const fail = (message: string) => ({ data: null, error: { message, code: 'P0001' } });

beforeEach(() => vi.resetAllMocks());

describe('createReview', () => {
  it('envia a nota e o comentário e devolve a avaliação em camelCase', async () => {
    mocks.rpc.mockResolvedValue(
      ok([{ id: 'r1', rating: 4, comment: 'Bom', created_at: '2026-12-01T10:00:00+00:00' }]),
    );
    const review = await createReview('o1', 4, 'Bom');
    expect(mocks.rpc).toHaveBeenCalledWith('create_review', {
      p_order_id: 'o1',
      p_rating: 4,
      p_comment: 'Bom',
    });
    expect(review).toEqual({ rating: 4, comment: 'Bom', createdAt: '2026-12-01T10:00:00+00:00' });
  });

  it('um comentário vazio ou só com espaços não é enviado (fica null na base)', async () => {
    mocks.rpc.mockResolvedValue(
      ok([{ id: 'r1', rating: 5, comment: null, created_at: '2026-12-01T10:00:00+00:00' }]),
    );
    await createReview('o1', 5, '   ');
    expect(mocks.rpc).toHaveBeenCalledWith('create_review', {
      p_order_id: 'o1',
      p_rating: 5,
      p_comment: undefined,
    });
  });

  it('ALREADY_REVIEWED vira RpcError com o código e o texto', async () => {
    mocks.rpc.mockResolvedValue(fail('ALREADY_REVIEWED'));
    const err = await createReview('o1', 5, null).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ code: 'ALREADY_REVIEWED', message: MESSAGES.alreadyReviewed });
  });
});

describe('listStoreReviews', () => {
  const row = (i: number) => ({
    id: `r${i}`,
    rating: 5,
    comment: `Comentário ${i}`,
    created_at: `2026-11-${String(30 - (i % 28)).padStart(2, '0')}T10:00:00+00:00`,
    is_mine: i === 0,
  });

  it('pede uma página a mais e devolve o cursor do último', async () => {
    mocks.rpc.mockResolvedValue(
      ok(Array.from({ length: REVIEWS_PAGE_SIZE + 1 }, (_, i) => row(i))),
    );
    const page = await listStoreReviews('doces-da-ana');
    expect(mocks.rpc).toHaveBeenCalledWith('list_store_reviews', {
      p_slug: 'doces-da-ana',
      p_limit: REVIEWS_PAGE_SIZE + 1,
    });
    expect(page.items).toHaveLength(REVIEWS_PAGE_SIZE);
    expect(page.items[0]).toEqual({
      id: 'r0',
      rating: 5,
      comment: 'Comentário 0',
      createdAt: row(0).created_at,
      isMine: true,
    });
    const last = page.items[REVIEWS_PAGE_SIZE - 1]!;
    expect(page.next).toEqual({ createdAt: last.createdAt, id: last.id });
  });

  it('envia o cursor e não devolve next na última página', async () => {
    mocks.rpc.mockResolvedValue(ok([row(1)]));
    const page = await listStoreReviews('doces-da-ana', { createdAt: 'c', id: 'r9' });
    expect(mocks.rpc).toHaveBeenCalledWith('list_store_reviews', {
      p_slug: 'doces-da-ana',
      p_limit: REVIEWS_PAGE_SIZE + 1,
      p_cursor_at: 'c',
      p_cursor_id: 'r9',
    });
    expect(page.next).toBeNull();
  });
});
