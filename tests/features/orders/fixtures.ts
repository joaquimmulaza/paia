// Pedidos de exemplo para os testes dos ecrãs do comprador (C10–C13). Nomes ilustrativos.
import type { OrderDetail, OrderSummary } from '@/features/orders/types';

/** 11:00 em Luanda. */
export const NOW = new Date('2026-11-30T10:00:00Z');

/** Aceite, com a contraproposta do vendedor (C11). */
export function detail(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 'o1',
    code: 'A3F2K9',
    status: 'accepted',
    agreementStatus: 'seller_counter',
    store: { name: 'Doces da Ana', slug: 'doces-da-ana' },
    buyerDisplayName: 'Marta S.',
    totalKz: 4200,
    createdAt: '2026-11-30T08:12:00Z',
    acceptedAt: '2026-11-30T08:38:00Z',
    readyAt: null,
    deliveredAt: null,
    completedAt: null,
    cancelledAt: null,
    completedBy: null,
    cancelledBy: null,
    cancelReasonCode: null,
    cancelReasonText: null,
    rejectedReason: null,
    lastProposalId: 2,
    checkoutGroupId: 'g1',
    items: [
      {
        productId: 'p1',
        productName: 'Fatia de bolo de chocolate',
        unitPriceKz: 1500,
        quantity: 2,
      },
      { productId: 'p2', productName: 'Brigadeiros (6)', unitPriceKz: 1200, quantity: 1 },
    ],
    delivery: {
      mode: 'meeting_point',
      building: null,
      room: null,
      meetingPoint: 'Cantina',
      preferredAt: '2026-11-30T11:00:00Z',
      notes: null,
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
        timeAt: '2026-11-30T09:30:00Z',
        message: null,
        createdAt: '2026-11-30T08:12:00Z',
      },
      {
        id: 2,
        byRole: 'seller',
        mode: 'meeting_point',
        building: null,
        room: null,
        meetingPoint: 'Cantina',
        timeAt: '2026-11-30T11:00:00Z',
        message: 'Às 10:30 estou em aula. Pode ser ao meio-dia?',
        createdAt: '2026-11-30T08:40:00Z',
      },
    ],
    review: null,
    reviewDeadline: null,
    reportDeadline: null,
    events: [
      { type: 'created', actorRole: 'buyer', createdAt: '2026-11-30T08:12:00Z' },
      { type: 'accepted', actorRole: 'seller', createdAt: '2026-11-30T08:38:00Z' },
      { type: 'location_proposed', actorRole: 'seller', createdAt: '2026-11-30T08:40:00Z' },
    ],
    ...overrides,
  };
}

/** O local combinado (Entrega na sala, B, 12, às 12:00). */
export const agreedDelivery: OrderDetail['delivery'] = {
  mode: 'classroom',
  building: 'B',
  room: '12',
  meetingPoint: null,
  preferredAt: '2026-11-30T11:00:00Z',
  notes: null,
  agreedAt: '2026-11-30T08:38:00Z',
};

export function summary(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: 'o1',
    code: 'A3F2K9',
    status: 'accepted',
    agreementStatus: 'seller_counter',
    storeName: 'Doces da Ana',
    storeSlug: 'doces-da-ana',
    totalKz: 4200,
    itemCount: 2,
    mode: 'meeting_point',
    building: null,
    room: null,
    meetingPoint: 'Cantina',
    needsAction: true,
    canReview: false,
    createdAt: '2026-11-30T08:12:00Z',
    checkoutGroupId: 'g1',
    ...overrides,
  };
}
