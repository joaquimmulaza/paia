import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));
// O setup simula o contador da navegação; aqui testa-se a api verdadeira.
vi.unmock('@/features/orders/api');

import {
  acceptOrder,
  agreeLocation,
  cancelOrderAsBuyer,
  cancelOrderAsSeller,
  confirmLocation,
  confirmReceived,
  countMyOrdersNeedingAction,
  countStoreOrders,
  getMyOrder,
  getOrderContacts,
  getStoreOrder,
  listMyOrders,
  listStoreOrders,
  markDelivered,
  markReady,
  proposeLocation,
  rejectOrder,
} from '@/features/orders/api';
import type { ProposalInput } from '@/features/orders/types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const ok = (data: unknown) => ({ data, error: null });
const fail = (message: string) => ({ data: null, error: { message, code: 'P0001' } });

beforeEach(() => vi.resetAllMocks());

const myOrderRow = (i: number) => ({
  id: `o${i}`,
  code: 'ABC234',
  status: 'accepted',
  agreement_status: 'seller_counter',
  store_name: 'Doces',
  store_slug: 'doces',
  total_kz: 600,
  item_count: 2,
  mode: 'classroom',
  building: 'B',
  room: '12',
  meeting_point: null,
  needs_action: true,
  can_review: false,
  created_at: `2026-11-28T09:0${i % 10}:00+00:00`,
  checkout_group_id: 'g1',
});

describe('listMyOrders', () => {
  it('pede uma linha a mais e converte; sem cursor não manda o cursor', async () => {
    mocks.rpc.mockResolvedValue(ok([myOrderRow(1)]));
    const page = await listMyOrders('active');
    expect(mocks.rpc).toHaveBeenCalledWith('list_my_orders', { p_filter: 'active', p_limit: 21 });
    expect(page).toEqual({
      items: [
        {
          id: 'o1',
          code: 'ABC234',
          status: 'accepted',
          agreementStatus: 'seller_counter',
          storeName: 'Doces',
          storeSlug: 'doces',
          totalKz: 600,
          itemCount: 2,
          mode: 'classroom',
          building: 'B',
          room: '12',
          meetingPoint: null,
          needsAction: true,
          canReview: false,
          createdAt: '2026-11-28T09:01:00+00:00',
          checkoutGroupId: 'g1',
        },
      ],
      next: null,
    });
  });

  it('com mais de 20 linhas devolve o cursor da última mostrada', async () => {
    mocks.rpc.mockResolvedValue(ok(Array.from({ length: 21 }, (_, i) => myOrderRow(i))));
    const page = await listMyOrders('done', { createdAt: 'c', id: 'x' });
    expect(mocks.rpc).toHaveBeenCalledWith('list_my_orders', {
      p_filter: 'done',
      p_limit: 21,
      p_cursor_at: 'c',
      p_cursor_id: 'x',
    });
    expect(page.items).toHaveLength(20);
    expect(page.next).toEqual({ createdAt: page.items[19]!.createdAt, id: 'o19' });
  });
});

describe('listStoreOrders e contagens', () => {
  it('converte as linhas da loja (sem item, o primeiro fica nulo)', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          id: 'o1',
          code: 'ABC234',
          status: 'pending_seller',
          agreement_status: 'buyer_proposed',
          buyer_display_name: 'Lia M.',
          total_kz: 900,
          item_count: 0,
          first_item_name: null,
          first_item_quantity: null,
          mode: 'arrange',
          preferred_at: null,
          created_at: '2026-11-28T09:00:00+00:00',
        },
      ]),
    );
    const page = await listStoreOrders('new');
    expect(mocks.rpc).toHaveBeenCalledWith('list_store_orders', { p_filter: 'new', p_limit: 21 });
    expect(page.items[0]).toEqual({
      id: 'o1',
      code: 'ABC234',
      status: 'pending_seller',
      agreementStatus: 'buyer_proposed',
      buyerDisplayName: 'Lia M.',
      totalKz: 900,
      itemCount: 0,
      firstItemName: null,
      firstItemQuantity: null,
      mode: 'arrange',
      preferredAt: null,
      createdAt: '2026-11-28T09:00:00+00:00',
    });
  });

  it('countStoreOrders converte e, sem linha, dá zeros', async () => {
    mocks.rpc.mockResolvedValueOnce(ok([{ new_count: 5, active_count: 3, stale_new_count: 1 }]));
    expect(await countStoreOrders()).toEqual({ newCount: 5, activeCount: 3, staleNewCount: 1 });
    mocks.rpc.mockResolvedValueOnce(ok([]));
    expect(await countStoreOrders()).toEqual({ newCount: 0, activeCount: 0, staleNewCount: 0 });
  });

  it('countMyOrdersNeedingAction devolve o número', async () => {
    mocks.rpc.mockResolvedValue(ok(2));
    expect(await countMyOrdersNeedingAction()).toBe(2);
    expect(mocks.rpc).toHaveBeenCalledWith('count_my_orders_needing_action');
  });
});

const orderJson = {
  id: 'o1',
  code: 'ABC234',
  status: 'accepted',
  agreement_status: 'seller_counter',
  store: { name: 'Doces', slug: 'doces' },
  buyer_display_name: 'Marta S.',
  total_kz: 600,
  created_at: '2026-11-28T09:00:00+00:00',
  accepted_at: '2026-11-28T09:10:00+00:00',
  ready_at: null,
  delivered_at: null,
  completed_at: null,
  cancelled_at: null,
  completed_by: null,
  cancelled_by: null,
  cancel_reason_code: null,
  cancel_reason_text: null,
  rejected_reason: null,
  last_proposal_id: 12,
  checkout_group_id: 'g1',
  items: [{ product_id: 'p1', product_name: 'Bolo', unit_price_kz: 300, quantity: 2 }],
  delivery: {
    mode: 'meeting_point',
    building: null,
    room: null,
    meeting_point: 'Cantina',
    preferred_at: '2026-11-28T11:00:00+00:00',
    notes: null,
    agreed_at: null,
  },
  proposals: [
    {
      id: 12,
      by_role: 'seller',
      mode: 'meeting_point',
      building: null,
      room: null,
      meeting_point: 'Cantina',
      time_at: '2026-11-28T11:00:00+00:00',
      message: 'Pode ser?',
      created_at: '2026-11-28T09:10:00+00:00',
    },
  ],
  events: [{ type: 'created', actor_role: 'buyer', created_at: '2026-11-28T09:00:00+00:00' }],
};

describe('avaliação e prazos no pedido (F4a)', () => {
  it('mapeia review, review_deadline e report_deadline', async () => {
    mocks.rpc.mockResolvedValue(
      ok({
        ...orderJson,
        review: { rating: 4, comment: 'Bom', created_at: '2026-12-01T10:00:00+00:00' },
        review_deadline: '2026-12-31T10:00:00+00:00',
        report_deadline: '2026-12-31T10:00:00+00:00',
      }),
    );
    const order = await getMyOrder('abc234');
    expect(order?.review).toEqual({
      rating: 4,
      comment: 'Bom',
      createdAt: '2026-12-01T10:00:00+00:00',
    });
    expect(order?.reviewDeadline).toBe('2026-12-31T10:00:00+00:00');
    expect(order?.reportDeadline).toBe('2026-12-31T10:00:00+00:00');
  });

  it('sem avaliação nem prazos: null', async () => {
    mocks.rpc.mockResolvedValue(
      ok({ ...orderJson, review: null, review_deadline: null, report_deadline: null }),
    );
    const order = await getMyOrder('abc234');
    expect(order).toMatchObject({ review: null, reviewDeadline: null, reportDeadline: null });
  });
});

describe('getMyOrder e getStoreOrder', () => {
  it('converte o pedido inteiro para camelCase', async () => {
    mocks.rpc.mockResolvedValue(ok(orderJson));
    const order = await getMyOrder('abc234');
    expect(mocks.rpc).toHaveBeenCalledWith('get_my_order', { p_code: 'abc234' });
    expect(order).toEqual({
      id: 'o1',
      code: 'ABC234',
      status: 'accepted',
      agreementStatus: 'seller_counter',
      store: { name: 'Doces', slug: 'doces' },
      buyerDisplayName: 'Marta S.',
      totalKz: 600,
      createdAt: '2026-11-28T09:00:00+00:00',
      acceptedAt: '2026-11-28T09:10:00+00:00',
      readyAt: null,
      deliveredAt: null,
      completedAt: null,
      cancelledAt: null,
      completedBy: null,
      cancelledBy: null,
      cancelReasonCode: null,
      cancelReasonText: null,
      rejectedReason: null,
      lastProposalId: 12,
      checkoutGroupId: 'g1',
      review: null,
      reviewDeadline: null,
      reportDeadline: null,
      items: [{ productId: 'p1', productName: 'Bolo', unitPriceKz: 300, quantity: 2 }],
      delivery: {
        mode: 'meeting_point',
        building: null,
        room: null,
        meetingPoint: 'Cantina',
        preferredAt: '2026-11-28T11:00:00+00:00',
        notes: null,
        agreedAt: null,
      },
      proposals: [
        {
          id: 12,
          byRole: 'seller',
          mode: 'meeting_point',
          building: null,
          room: null,
          meetingPoint: 'Cantina',
          timeAt: '2026-11-28T11:00:00+00:00',
          message: 'Pode ser?',
          createdAt: '2026-11-28T09:10:00+00:00',
        },
      ],
      events: [{ type: 'created', actorRole: 'buyer', createdAt: '2026-11-28T09:00:00+00:00' }],
    });
  });

  it('do lado da loja não há grupo de checkout', async () => {
    const storeJson: Partial<typeof orderJson> = { ...orderJson };
    delete storeJson.checkout_group_id;
    mocks.rpc.mockResolvedValue(ok(storeJson));
    const order = await getStoreOrder('ABC234');
    expect(mocks.rpc).toHaveBeenCalledWith('get_store_order', { p_code: 'ABC234' });
    expect(order?.checkoutGroupId).toBeNull();
  });

  it('NOT_FOUND dá null (o ecrã mostra «Não encontrámos»)', async () => {
    mocks.rpc.mockResolvedValue(fail('NOT_FOUND'));
    expect(await getMyOrder('ZZZZZZ')).toBeNull();
  });

  it('os outros erros passam', async () => {
    mocks.rpc.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(getMyOrder('ABC234')).rejects.toThrow(MESSAGES.generic);
  });
});

describe('getOrderContacts', () => {
  it('a outra parte, em camelCase', async () => {
    mocks.rpc.mockResolvedValue(ok([{ first_name: 'Ana', phone: '923000000' }]));
    expect(await getOrderContacts('o1')).toEqual({ firstName: 'Ana', phone: '923000000' });
    expect(mocks.rpc).toHaveBeenCalledWith('get_order_contacts', { p_order_id: 'o1' });
  });

  it('sem linha, null', async () => {
    mocks.rpc.mockResolvedValue(ok([]));
    expect(await getOrderContacts('o1')).toBeNull();
  });
});

const proposal: ProposalInput = {
  mode: 'classroom',
  building: 'Bloco A',
  room: '3',
  meetingPoint: null,
  preferredAt: '2026-11-28T12:30:00+01:00',
  message: 'Às 12:30?',
};
const proposalJson = {
  mode: 'classroom',
  building: 'Bloco A',
  room: '3',
  meeting_point: null,
  preferred_at: '2026-11-28T11:30:00.000Z',
  message: 'Às 12:30?',
};

describe('transições', () => {
  beforeEach(() => mocks.rpc.mockResolvedValue(ok(null)));

  it('acceptOrder a confirmar manda o id da proposta vista', async () => {
    await acceptOrder('o1', { confirm: true, expectedProposalId: 12 });
    expect(mocks.rpc).toHaveBeenCalledWith('accept_order', {
      p_order_id: 'o1',
      p_confirm: true,
      p_expected_proposal_id: 12,
    });
  });

  it('acceptOrder a contrapor manda a proposta com a hora em toISOString', async () => {
    await acceptOrder('o1', { confirm: false, proposal, expectedProposalId: 12 });
    expect(mocks.rpc).toHaveBeenCalledWith('accept_order', {
      p_order_id: 'o1',
      p_confirm: false,
      p_proposal: proposalJson,
      p_expected_proposal_id: 12,
    });
  });

  it('proposeLocation manda a proposta', async () => {
    await proposeLocation('o1', proposal);
    expect(mocks.rpc).toHaveBeenCalledWith('propose_location', {
      p_order_id: 'o1',
      p_proposal: proposalJson,
    });
  });

  it('uma proposta com a hora sem fuso não é enviada', async () => {
    await expect(
      proposeLocation('o1', { ...proposal, preferredAt: '2026-11-28 12:30' }),
    ).rejects.toMatchObject({ code: 'INVALID_TIME' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('agreeLocation e confirmLocation mandam o id esperado', async () => {
    await agreeLocation('o1', 12);
    await confirmLocation('o1', 13);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'agree_location', {
      p_order_id: 'o1',
      p_expected_proposal_id: 12,
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'confirm_location', {
      p_order_id: 'o1',
      p_expected_proposal_id: 13,
    });
  });

  it('rejeitar e cancelar mandam os motivos', async () => {
    await rejectOrder('o1', 'Sem stock');
    await cancelOrderAsBuyer('o1');
    await cancelOrderAsSeller('o1', 'buyer_no_show', 'Esperei 20 min');
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'reject_order', {
      p_order_id: 'o1',
      p_reason: 'Sem stock',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'cancel_order_as_buyer', { p_order_id: 'o1' });
    expect(mocks.rpc).toHaveBeenNthCalledWith(3, 'cancel_order_as_seller', {
      p_order_id: 'o1',
      p_reason_code: 'buyer_no_show',
      p_reason_text: 'Esperei 20 min',
    });
  });

  it('pronto, entregue e recebido', async () => {
    await markReady('o1');
    await markDelivered('o1');
    await confirmReceived('o1');
    expect(mocks.rpc.mock.calls.map((c) => c[0])).toEqual([
      'mark_ready',
      'mark_delivered',
      'confirm_received',
    ]);
  });

  it.each([
    ['INVALID_TRANSITION', 'Este pedido mudou. Atualizámos o estado.'],
    ['STALE_PROPOSAL', 'Este pedido mudou. Atualizámos o estado.'],
    ['LOCATION_NOT_AGREED', 'Primeiro combinem o local. Depois marca como pronto.'],
    ['STORE_NOT_APPROVED', 'Esta loja não está a aceitar pedidos agora.'],
  ])('%s tem o texto do pedido e o código', async (code, text) => {
    mocks.rpc.mockResolvedValue(fail(code));
    const err = await markReady('o1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ code, message: text });
  });
});
