import { describe, expect, it } from 'vitest';
import {
  buyerStatusText,
  closedReason,
  currentStep,
  historyLine,
  needsActionLabel,
  sentLine,
} from '@/features/orders/order-text';
import { detail, NOW } from './fixtures';

describe('historyLine', () => {
  it.each([
    ['created', 'buyer', 'Enviaste o pedido.'],
    ['accepted', 'seller', 'O vendedor aceitou o pedido.'],
    ['rejected', 'seller', 'O vendedor rejeitou o pedido.'],
    ['location_proposed', 'seller', 'O vendedor propôs outro local.'],
    ['location_proposed', 'buyer', 'Propuseste outro local.'],
    ['location_agreed', 'buyer', 'Aceitaste o local.'],
    ['location_agreed', 'seller', 'O vendedor confirmou o local.'],
    ['ready', 'seller', 'O vendedor marcou o pedido como pronto.'],
    ['delivered', 'seller', 'O vendedor marcou o pedido como entregue.'],
    ['completed', 'buyer', 'Confirmaste que recebeste o pedido.'],
    ['completed', 'system', 'O pedido ficou concluído automaticamente.'],
    ['cancelled', 'buyer', 'Cancelaste o pedido.'],
    ['cancelled', 'seller', 'O vendedor cancelou o pedido.'],
    ['cancelled', 'admin', 'A equipa do PAIÁ cancelou o pedido.'],
  ] as const)('%s por %s → «%s»', (type, actorRole, text) => {
    expect(historyLine({ type, actorRole, createdAt: '2026-11-30T08:00:00Z' })).toBe(text);
  });

  it('um tipo desconhecido não tem linha', () => {
    expect(historyLine({ type: 'other', actorRole: 'system', createdAt: 'x' })).toBeNull();
  });
});

describe('currentStep', () => {
  it.each([
    ['pending_seller', 0],
    ['accepted', 1],
    ['ready_for_handover', 2],
    ['delivered', 3],
    ['completed', 4],
  ] as const)('%s → passo %i', (status, step) => {
    expect(currentStep(status)).toBe(step);
  });
});

describe('sentLine', () => {
  it('hoje e ontem em minúsculas, outro dia com «a»', () => {
    expect(sentLine('2026-11-30T08:12:00Z', NOW)).toBe(
      'Enviado hoje, 09:12. À espera da resposta do vendedor.',
    );
    expect(sentLine('2026-11-29T08:12:00Z', NOW)).toBe(
      'Enviado ontem, 09:12. À espera da resposta do vendedor.',
    );
    expect(sentLine('2026-11-20T08:12:00Z', NOW)).toBe(
      'Enviado a 20/11/26, 09:12. À espera da resposta do vendedor.',
    );
  });
});

describe('needsActionLabel', () => {
  it('singular e plural', () => {
    expect(needsActionLabel(1)).toBe('1 pedido precisa de ti');
    expect(needsActionLabel(3)).toBe('3 pedidos precisam de ti');
  });
});

describe('buyerStatusText', () => {
  it('com a contraproposta do vendedor (C11)', () => {
    expect(buyerStatusText(detail(), NOW)).toBe(
      'O vendedor aceitou o teu pedido, mas propôs outro local. Responde para ele poder preparar a entrega.',
    );
  });

  it('com a contraproposta numa hora já passada (C11c)', () => {
    const order = detail({
      delivery: { ...detail().delivery, preferredAt: '2026-11-30T08:00:00Z' },
    });
    expect(buyerStatusText(order, NOW)).toBe(
      'O vendedor propôs outro local, mas a hora já passou. Propõe uma nova hora.',
    );
  });

  it('rejeitado, cancelado por ti e pelo vendedor (C13)', () => {
    expect(buyerStatusText(detail({ status: 'rejected' }), NOW)).toBe(
      'O vendedor não pôde aceitar o teu pedido. Não tens nada a pagar.',
    );
    expect(buyerStatusText(detail({ status: 'cancelled', cancelledBy: 'buyer' }), NOW)).toBe(
      'Cancelaste este pedido.',
    );
    expect(buyerStatusText(detail({ status: 'cancelled', cancelledBy: 'seller' }), NOW)).toBe(
      'O vendedor cancelou o pedido na entrega.',
    );
  });

  it('entregue (C12)', () => {
    expect(buyerStatusText(detail({ status: 'delivered', agreementStatus: 'agreed' }), NOW)).toBe(
      'O vendedor marcou o pedido como entregue. Confirma que recebeste.',
    );
  });
});

describe('cancelado pela equipa (C13e)', () => {
  const order = detail({
    status: 'cancelled',
    cancelledBy: 'admin',
    cancelReasonText: 'O vendedor não respondeu ao pedido em 3 dias.',
  });
  it('o estado e o motivo', () => {
    expect(buyerStatusText(order, NOW)).toBe(
      'A equipa do PAIÁ cancelou este pedido. Não tens nada a pagar.',
    );
    expect(closedReason(order)).toBe('O vendedor não respondeu ao pedido em 3 dias.');
  });
  it('o histórico', () => {
    expect(
      historyLine({ type: 'cancelled', actorRole: 'admin', createdAt: '2026-11-30T09:45:00Z' }),
    ).toBe('A equipa do PAIÁ cancelou o pedido.');
  });
});
