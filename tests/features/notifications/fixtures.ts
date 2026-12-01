// Notificações de exemplo para o K04 e o sino. Nomes ilustrativos.
import type { AppNotification } from '@/features/notifications/types';

/** 11:00 em Luanda. */
export const NOW = new Date('2026-11-30T10:00:00Z');

export function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'location_proposed',
    orderId: 'o1',
    orderCode: 'A3F2K9',
    storeId: null,
    storeName: 'Doces da Ana',
    storeSlug: 'doces-da-ana',
    forSeller: false,
    buyerDisplayName: 'Marta S.',
    productId: null,
    productName: null,
    orderCancelledBy: null,
    readAt: null,
    createdAt: '2026-11-30T08:40:00Z',
    ...overrides,
  };
}
