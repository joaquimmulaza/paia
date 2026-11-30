// Rótulos do pedido: a etiqueta de estado (p-tag) e a modalidade de entrega, como no design
// system (EtiquetaEstado, ModalidadeEntrega).
import type { DeliveryMode, Location, OrderStatus } from './types';

/** As variantes p-tag do pedido. */
export type OrderTagVariant = 'waiting' | 'accepted' | 'ready' | 'delivered' | 'done' | 'cancelled';

export const STATUS_TAG: Record<OrderStatus, { label: string; variant: OrderTagVariant }> = {
  pending_seller: { label: 'A aguardar', variant: 'waiting' },
  accepted: { label: 'Aceite', variant: 'accepted' },
  ready_for_handover: { label: 'Pronto', variant: 'ready' },
  delivered: { label: 'Entregue', variant: 'delivered' },
  completed: { label: 'Concluído', variant: 'done' },
  rejected: { label: 'Rejeitado', variant: 'cancelled' },
  cancelled: { label: 'Cancelado', variant: 'cancelled' },
};

export const MODE_LABEL: Record<DeliveryMode, string> = {
  classroom: 'Entrega na sala',
  meeting_point: 'Ponto de encontro',
  arrange: 'Combinar com o vendedor',
};

/** «Entrega na sala · Bloco B · 12», «Ponto de encontro · Cantina» ou «Combinar com o vendedor». */
export function locationSummary(l: Location): string {
  const parts =
    l.mode === 'classroom'
      ? [l.building, l.room]
      : l.mode === 'meeting_point'
        ? [l.meetingPoint]
        : [];
  return [MODE_LABEL[l.mode], ...parts.filter((p): p is string => !!p && p.trim() !== '')].join(
    ' · ',
  );
}
