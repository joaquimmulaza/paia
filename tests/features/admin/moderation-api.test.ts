import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import {
  countOpenReports,
  getReport,
  listAdminStores,
  listModerationProducts,
  listModerationReviews,
  listReports,
  moderateProduct,
  moderateReview,
  resolveReport,
  setStoreSuspension,
} from '@/features/admin/moderation-api';
import { MESSAGES } from '@/lib/errors';

const ok = (data: unknown) => ({ data, error: null });
const fail = (message: string) => ({ data: null, error: { message, code: 'P0001' } });

beforeEach(() => vi.resetAllMocks());

describe('denúncias (A04)', () => {
  it('listReports pede uma a mais e converte', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          id: 'r1',
          target_kind: 'product',
          target_label: 'Gelado',
          store_name: 'Gelados',
          order_code: null,
          reason: 'expired',
          created_at: '2026-12-01T08:00:00Z',
          resolution_code: null,
          resolved_at: null,
        },
      ]),
    );
    const page = await listReports('open');
    expect(mocks.rpc).toHaveBeenCalledWith('admin_list_reports', { p_status: 'open', p_limit: 21 });
    expect(page.items[0]).toEqual({
      id: 'r1',
      targetKind: 'product',
      targetLabel: 'Gelado',
      storeName: 'Gelados',
      orderCode: null,
      reason: 'expired',
      createdAt: '2026-12-01T08:00:00Z',
      resolutionCode: null,
      resolvedAt: null,
    });
    expect(page.next).toBeNull();
  });

  it('getReport converte o detalhe', async () => {
    mocks.rpc.mockResolvedValue(
      ok({
        id: 'r1',
        target_kind: 'user',
        target_label: 'Marta S.',
        product_id: null,
        review_id: null,
        store: { id: 's1', name: 'Doces', slug: 'doces', status: 'approved' },
        product_status: null,
        review: null,
        order: { code: 'A3F2K9', status: 'completed' },
        reason: 'no_show',
        description: null,
        created_at: '2026-12-01T08:00:00Z',
        status: 'open',
        resolution_code: null,
        internal_note: null,
        resolved_at: null,
        resolved_by_name: null,
        others_open: 0,
        context_open: 2,
      }),
    );
    const r = await getReport('r1');
    expect(mocks.rpc).toHaveBeenCalledWith('admin_get_report', { p_id: 'r1' });
    expect(r).toMatchObject({
      targetKind: 'user',
      targetLabel: 'Marta S.',
      order: { code: 'A3F2K9', status: 'completed' },
      store: { id: 's1', name: 'Doces', slug: 'doces', status: 'approved' },
      othersOpen: 0,
      contextOpen: 2,
    });
  });

  it('resolveReport envia a decisão e devolve quantas fechou', async () => {
    mocks.rpc.mockResolvedValue(ok(3));
    const n = await resolveReport({
      id: 'r1',
      resolution: 'hidden',
      ownerReason: 'Fora da validade',
      internalNote: '',
    });
    expect(mocks.rpc).toHaveBeenCalledWith('admin_resolve_report', {
      p_id: 'r1',
      p_resolution: 'hidden',
      p_owner_reason: 'Fora da validade',
      p_suspension_reason: undefined,
      p_internal_note: undefined,
    });
    expect(n).toBe(3);
  });

  it('ALREADY_DECIDED e NOTE_REQUIRED têm código e texto', async () => {
    mocks.rpc.mockResolvedValue(fail('ALREADY_DECIDED'));
    await expect(resolveReport({ id: 'r1', resolution: 'no_action' })).rejects.toMatchObject({
      code: 'ALREADY_DECIDED',
      message: MESSAGES.reportAlreadyDecided,
    });
    mocks.rpc.mockResolvedValue(fail('NOTE_REQUIRED'));
    await expect(resolveReport({ id: 'r1', resolution: 'no_action' })).rejects.toMatchObject({
      code: 'NOTE_REQUIRED',
      message: MESSAGES.noteRequired,
    });
  });

  it('countOpenReports devolve um número', async () => {
    mocks.rpc.mockResolvedValue(ok(7));
    expect(await countOpenReports()).toBe(7);
  });
});

describe('lojas, produtos e avaliações (A02, A03)', () => {
  it('listAdminStores e setStoreSuspension', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          id: 's1',
          name: 'Doces',
          slug: 'doces',
          owner_name: 'Ana P.',
          products_count: 3,
          orders_30d: 9,
          status: 'approved',
          open_reports: 1,
        },
      ]),
    );
    expect(await listAdminStores({ q: 'doc' })).toEqual([
      {
        id: 's1',
        name: 'Doces',
        slug: 'doces',
        ownerName: 'Ana P.',
        productsCount: 3,
        orders30d: 9,
        status: 'approved',
        openReports: 1,
      },
    ]);
    expect(mocks.rpc).toHaveBeenCalledWith('admin_list_stores', {
      p_q: 'doc',
      p_status: undefined,
    });
    mocks.rpc.mockResolvedValue(ok('suspended'));
    expect(
      await setStoreSuspension({
        storeId: 's1',
        suspended: true,
        reason: 'other',
        note: 'Fala connosco.',
        expectedStatus: 'approved',
      }),
    ).toBe('suspended');
    expect(mocks.rpc).toHaveBeenLastCalledWith('admin_set_store_suspension', {
      p_store_id: 's1',
      p_suspended: true,
      p_reason: 'other',
      p_note: 'Fala connosco.',
      p_expected_status: 'approved',
    });
  });

  it('produtos e avaliações', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          id: 'p1',
          name: 'Gelado',
          store_name: 'Gelados',
          price_kz: 800,
          moderation_status: 'visible',
          moderation_reason: null,
          open_reports: 2,
          top_reason: 'expired',
        },
      ]),
    );
    expect((await listModerationProducts('reported'))[0]).toEqual({
      id: 'p1',
      name: 'Gelado',
      storeName: 'Gelados',
      priceKz: 800,
      moderationStatus: 'visible',
      moderationReason: null,
      openReports: 2,
      topReason: 'expired',
    });
    mocks.rpc.mockResolvedValue(ok(null));
    await moderateProduct({ id: 'p1', status: 'hidden', reason: 'Fora da validade' });
    expect(mocks.rpc).toHaveBeenLastCalledWith('admin_moderate_product', {
      p_id: 'p1',
      p_status: 'hidden',
      p_reason: 'Fora da validade',
      p_note: undefined,
    });
    mocks.rpc.mockResolvedValue(
      ok([
        {
          id: 'v1',
          rating: 2,
          comment: 'Mau',
          store_name: 'Doces',
          created_at: '2026-12-01T08:00:00Z',
          moderation_status: 'visible',
          moderation_reason: null,
          open_reports: 1,
        },
      ]),
    );
    expect((await listModerationReviews('reported'))[0]).toMatchObject({
      id: 'v1',
      rating: 2,
      storeName: 'Doces',
      openReports: 1,
    });
    mocks.rpc.mockResolvedValue(ok(null));
    await moderateReview({ id: 'v1', status: 'visible' });
    expect(mocks.rpc).toHaveBeenLastCalledWith('admin_moderate_review', {
      p_id: 'v1',
      p_status: 'visible',
      p_reason: undefined,
      p_note: undefined,
    });
  });
});
