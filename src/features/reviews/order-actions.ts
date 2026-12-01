// O que cada lado pode fazer num pedido (spec do F4a §3). O servidor decide sempre; isto só
// escolhe que botões mostrar, com os prazos que o pedido traz (`reviewDeadline`, `reportDeadline`).
import type { OrderDetail } from '@/features/orders/types';

type OrderFacts = Pick<
  OrderDetail,
  'status' | 'review' | 'reviewDeadline' | 'reportDeadline' | 'acceptedAt'
>;

const before = (deadline: string | null, now: Date) =>
  deadline === null || now.getTime() < new Date(deadline).getTime();

/** Comprador: avaliar (concluído, no prazo, sem avaliação) e «Tive um problema». */
export function buyerActions(order: OrderFacts, now: Date) {
  const canReview =
    order.status === 'completed' &&
    order.review === null &&
    order.reviewDeadline !== null &&
    before(order.reviewDeadline, now);
  const canReport =
    order.status === 'delivered' ||
    ((order.status === 'completed' || order.status === 'cancelled') &&
      order.reportDeadline !== null &&
      before(order.reportDeadline, now));
  return { canReview, canReport };
}

/** Vendedor: «Denunciar o comprador» se o pedido chegou a ser aceite, em curso ou no prazo. */
export function sellerCanReport(order: OrderFacts, now: Date): boolean {
  if (order.acceptedAt === null || order.status === 'rejected') return false;
  return before(order.reportDeadline, now);
}
