// Os textos dos pedidos do comprador (C10–C13): a frase do estado, os passos, o histórico e os
// contadores. Os do canvas estão como lá; os que o canvas não tinha estão no relatório da Task 9.
import { isPast } from '@/lib/delivery-time';
import { formatDayTime } from '@/lib/format';
import { locationSummary } from './labels';
import type { Location, OrderDetail, OrderEvent, OrderStatus, SellerCancelReason } from './types';

/** Os 5 passos do pedido (p-steps), pela ordem do ciclo. */
export const STEPS = ['Enviado', 'Aceite', 'Pronto', 'Entregue', 'Concluído'] as const;

const STEP_OF: Partial<Record<OrderStatus, number>> = {
  pending_seller: 0,
  accepted: 1,
  ready_for_handover: 2,
  delivered: 3,
  completed: 4,
};

/** O passo atual (0 a 4); `null` num pedido rejeitado ou cancelado, que não tem passos. */
export function currentStep(status: OrderStatus): number | null {
  return STEP_OF[status] ?? null;
}

/** Rejeitado ou cancelado: o cartão fechado do C13. */
export function isClosed(status: OrderStatus): boolean {
  return status === 'rejected' || status === 'cancelled';
}

/** O comprador pode cancelar até à entrega (regra 7). */
export function canCancel(status: OrderStatus): boolean {
  return status === 'pending_seller' || status === 'accepted' || status === 'ready_for_handover';
}

/** O contacto da outra parte só existe nestes estados (regra 11). */
export function hasContacts(status: OrderStatus): boolean {
  return status === 'accepted' || status === 'ready_for_handover' || status === 'delivered';
}

/** A contraproposta do vendedor, à espera da resposta do comprador. */
export function isSellerCounter(order: Pick<OrderDetail, 'status' | 'agreementStatus'>): boolean {
  return order.status === 'accepted' && order.agreementStatus === 'seller_counter';
}

/** A contraproposta tem uma hora que já passou: não se aceita, só se propõe outra (C11c). */
export function counterTimePassed(order: OrderDetail, now: Date): boolean {
  return isSellerCounter(order) && isPast(order.delivery.preferredAt, now);
}

/** A frase do cartão de estado (p-order__text). */
export function buyerStatusText(order: OrderDetail, now: Date): string {
  switch (order.status) {
    case 'pending_seller':
      return 'O vendedor vai aceitar ou recusar. Recebes uma notificação quando responder.';
    case 'accepted':
      if (order.agreementStatus === 'seller_counter') {
        return counterTimePassed(order, now)
          ? 'O vendedor propôs outro local, mas a hora já passou. Propõe uma nova hora.'
          : 'O vendedor aceitou o teu pedido, mas propôs outro local. Responde para ele poder preparar a entrega.';
      }
      return order.agreementStatus === 'agreed'
        ? 'O vendedor aceitou o teu pedido. O local está combinado.'
        : 'O vendedor aceitou o teu pedido. Falta ele confirmar o local que propuseste.';
    case 'ready_for_handover':
      return 'O pedido está pronto. O vendedor vai entregá-lo no local combinado.';
    case 'delivered':
      return 'O vendedor marcou o pedido como entregue. Confirma que recebeste.';
    case 'completed':
      return order.completedBy === 'auto'
        ? 'O pedido ficou concluído automaticamente 2 dias depois da entrega.'
        : 'Confirmaste que recebeste o pedido.';
    case 'rejected':
      return 'O vendedor não pôde aceitar o teu pedido. Não tens nada a pagar.';
    case 'cancelled':
      if (order.cancelledBy === 'buyer') return 'Cancelaste este pedido.';
      if (order.cancelledBy === 'seller') return 'O vendedor cancelou o pedido na entrega.';
      if (order.cancelledBy === 'admin')
        return 'A equipa do PAIÁ cancelou este pedido. Não tens nada a pagar.';
      return 'O pedido foi cancelado.';
  }
}

const SELLER_REASON: Record<SellerCancelReason, string> = {
  buyer_no_show: 'Não apareceste na entrega.',
  buyer_gave_up: 'Desististe do pedido.',
};

/** O motivo do C13 (p-reason), ou `null` sem motivo. */
export function closedReason(order: OrderDetail): string | null {
  if (order.status === 'rejected') return order.rejectedReason?.trim() || null;
  if (order.status !== 'cancelled') return null;
  const parts =
    order.cancelledBy === 'seller' && order.cancelReasonCode
      ? [SELLER_REASON[order.cancelReasonCode], order.cancelReasonText]
      : [order.cancelReasonText];
  return parts.filter((p): p is string => !!p && p.trim() !== '').join(' ') || null;
}

/** Uma linha do histórico (s-history), sem a data; `null` para um tipo que não se mostra. */
export function historyLine(event: OrderEvent): string | null {
  const buyer = event.actorRole === 'buyer';
  const seller = event.actorRole === 'seller';
  switch (event.type) {
    case 'created':
      return 'Enviaste o pedido.';
    case 'accepted':
      return 'O vendedor aceitou o pedido.';
    case 'rejected':
      return 'O vendedor rejeitou o pedido.';
    case 'location_proposed':
      return buyer ? 'Propuseste outro local.' : 'O vendedor propôs outro local.';
    case 'location_agreed':
      return buyer ? 'Aceitaste o local.' : 'O vendedor confirmou o local.';
    case 'ready':
      return 'O vendedor marcou o pedido como pronto.';
    case 'delivered':
      return 'O vendedor marcou o pedido como entregue.';
    case 'completed':
      return buyer
        ? 'Confirmaste que recebeste o pedido.'
        : 'O pedido ficou concluído automaticamente.';
    case 'cancelled':
      if (buyer) return 'Cancelaste o pedido.';
      if (seller) return 'O vendedor cancelou o pedido.';
      if (event.actorRole === 'admin') return 'A equipa do PAIÁ cancelou o pedido.';
      return 'O pedido foi cancelado.';
    default:
      return null;
  }
}

/** «Enviado hoje, 09:12. À espera da resposta do vendedor.» (C10, pedido a aguardar). */
export function sentLine(createdAt: string, now: Date): string {
  const when = formatDayTime(createdAt, now);
  const day = /^(Hoje|Ontem),/.test(when)
    ? when.charAt(0).toLowerCase() + when.slice(1)
    : `a ${when}`;
  return `Enviado ${day}. À espera da resposta do vendedor.`;
}

/** O nome do contador de «Pedidos» na navegação (X04). */
export function needsActionLabel(n: number): string {
  return n === 1 ? '1 pedido precisa de ti' : `${n} pedidos precisam de ti`;
}

/** «Hoje, 12:00», ou «O mais cedo possível» sem hora. */
export function whenText(at: string | null, now: Date): string {
  return at ? formatDayTime(at, now) : 'O mais cedo possível';
}

/** «Ponto de encontro · Cantina · Hoje, 12:00»; sem hora, só o local. */
export function placeWithTime(l: Location, at: string | null, now: Date): string {
  const place = locationSummary(l);
  return at ? `${place} · ${formatDayTime(at, now)}` : place;
}
