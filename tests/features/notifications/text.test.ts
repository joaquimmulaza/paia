import { describe, expect, it } from 'vitest';
import { notificationText } from '@/features/notifications/text';
import { notification } from './fixtures';

describe('notificationText (K04, folha X03)', () => {
  it.each([
    [
      'order_accepted',
      false,
      'Doces da Ana aceitou o teu pedido #A3F2K9.',
      undefined,
      '/pedidos/A3F2K9',
    ],
    [
      'order_rejected',
      false,
      'Doces da Ana rejeitou o pedido #A3F2K9.',
      undefined,
      '/pedidos/A3F2K9',
    ],
    [
      'location_proposed',
      false,
      'Doces da Ana propôs outro local para o pedido #A3F2K9.',
      'Responde para avançar.',
      '/pedidos/A3F2K9',
    ],
    [
      'order_delivered',
      false,
      'Doces da Ana marcou o pedido #A3F2K9 como entregue.',
      'Confirma que recebeste.',
      '/pedidos/A3F2K9',
    ],
    ['order_ready', false, 'O pedido #A3F2K9 está pronto.', undefined, '/pedidos/A3F2K9'],
    [
      'location_agreed',
      false,
      'O local do pedido #A3F2K9 está combinado.',
      undefined,
      '/pedidos/A3F2K9',
    ],
    [
      'order_completed',
      false,
      'O pedido #A3F2K9 foi concluído.',
      'Avalia a tua compra.',
      '/pedidos/A3F2K9',
    ],
    [
      'review_received',
      true,
      'Marta S. avaliou o pedido #A3F2K9.',
      undefined,
      '/vender/pedidos/A3F2K9',
    ],
    ['order_cancelled', false, 'O pedido #A3F2K9 foi cancelado.', undefined, '/pedidos/A3F2K9'],
    ['order_new', true, 'Novo pedido #A3F2K9.', 'Aceita ou rejeita.', '/vender/pedidos/A3F2K9'],
    [
      'location_proposed',
      true,
      'Marta S. propôs outro local para o pedido #A3F2K9.',
      'Confirma ou propõe outro.',
      '/vender/pedidos/A3F2K9',
    ],
    [
      'order_cancelled',
      true,
      'O pedido #A3F2K9 foi cancelado.',
      undefined,
      '/vender/pedidos/A3F2K9',
    ],
    [
      'order_completed',
      true,
      'O pedido #A3F2K9 foi concluído.',
      undefined,
      '/vender/pedidos/A3F2K9',
    ],
  ] as const)('%s (vendedor: %s)', (type, forSeller, text, hint, to) => {
    expect(notificationText(notification({ type, forSeller }))).toEqual({ text, hint, to });
  });

  it('a loja aprovada liga ao painel e a recusada ao estado', () => {
    const store = { orderId: null, orderCode: null, storeId: 's1', buyerDisplayName: null };
    expect(notificationText(notification({ ...store, type: 'store_approved' }))).toEqual({
      text: 'A tua loja foi aprovada.',
      hint: undefined,
      to: '/vender/loja',
    });
    expect(notificationText(notification({ ...store, type: 'store_rejected' }))).toEqual({
      text: 'A tua loja precisa de correções.',
      hint: undefined,
      to: '/vender/estado',
    });
  });
});

describe('notificationText · moderação (F4b1)', () => {
  it.each([
    [
      { type: 'product_hidden', productId: 'p1', productName: 'Gelado de manga' },
      'A equipa do PAIÁ ocultou Gelado de manga.',
      'Vê o motivo no produto.',
      '/vender/produtos/p1',
    ],
    [
      { type: 'product_shown', productId: 'p1', productName: 'Gelado de manga' },
      'Gelado de manga voltou a estar visível.',
      undefined,
      '/vender/produtos/p1',
    ],
    [{ type: 'store_suspended' }, 'A tua loja foi suspensa.', 'Vê o motivo.', '/vender/estado'],
    [{ type: 'store_reactivated' }, 'A tua loja foi reativada.', undefined, '/vender/loja'],
    [{ type: 'report_resolved' }, 'A tua denúncia foi analisada.', undefined, '/notificacoes'],
  ] as const)('%j', (overrides, text, hint, to) => {
    expect(
      notificationText(notification({ orderId: null, orderCode: null, ...overrides })),
    ).toEqual({ text, hint, to });
  });
});

describe('cancelado pela equipa (K04e)', () => {
  it.each([false, true])('o mesmo texto para os dois lados (vendedor: %s)', (forSeller) => {
    const t = notificationText(
      notification({ type: 'order_cancelled', forSeller, orderCancelledBy: 'admin' }),
    );
    expect(t.text).toBe('A equipa do PAIÁ cancelou o pedido #A3F2K9.');
    expect(t.hint).toBe('Vê o motivo no pedido.');
  });
});
