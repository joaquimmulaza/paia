// Pedidos de exemplo para os ecrãs do vendedor (V04, V07–V09). Nomes ilustrativos.
import type { OrderDetail, StoreOrderSummary } from '@/features/orders/types';
import { agreedDelivery, detail, NOW } from '../../orders/fixtures';

export { agreedDelivery, NOW };

/** Pedido novo (V08): a compradora pediu entrega na sala às 11:30 de Luanda. */
export function pendingOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return detail({
    code: 'C4D8P2',
    status: 'pending_seller',
    agreementStatus: 'buyer_proposed',
    acceptedAt: null,
    checkoutGroupId: null,
    lastProposalId: 1,
    totalKz: 3000,
    items: [
      {
        productId: 'p1',
        productName: 'Fatia de bolo de chocolate',
        unitPriceKz: 1500,
        quantity: 2,
      },
    ],
    delivery: {
      mode: 'classroom',
      building: 'B',
      room: '12',
      meetingPoint: null,
      preferredAt: '2026-11-30T10:30:00Z',
      notes: 'Estou na fila do meio, perto da janela.',
      agreedAt: null,
    },
    proposals: [
      {
        id: 1,
        byRole: 'buyer',
        mode: 'classroom',
        building: 'B',
        room: '12',
        meetingPoint: null,
        timeAt: '2026-11-30T10:30:00Z',
        message: null,
        createdAt: '2026-11-30T09:05:00Z',
      },
    ],
    events: [{ type: 'created', actorRole: 'buyer', createdAt: '2026-11-30T09:05:00Z' }],
    createdAt: '2026-11-30T09:05:00Z',
    ...overrides,
  });
}

/** Aceite com o local combinado (V09). */
export function acceptedOrder(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return detail({
    code: 'E2K9M4',
    status: 'accepted',
    agreementStatus: 'agreed',
    checkoutGroupId: null,
    delivery: agreedDelivery,
    ...overrides,
  });
}

export function storeSummary(overrides: Partial<StoreOrderSummary> = {}): StoreOrderSummary {
  return {
    id: 'o1',
    code: 'C4D8P2',
    status: 'pending_seller',
    agreementStatus: 'buyer_proposed',
    buyerDisplayName: 'Marta S.',
    totalKz: 3000,
    itemCount: 1,
    firstItemName: 'Fatia de bolo de chocolate',
    firstItemQuantity: 2,
    mode: 'classroom',
    preferredAt: null,
    createdAt: '2026-11-30T09:55:00Z',
    ...overrides,
  };
}

export const page = <T>(items: T[]) => ({ items, next: null });
