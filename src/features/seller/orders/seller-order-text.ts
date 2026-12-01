// Os textos dos pedidos do vendedor (V04, V07–V09). Os do canvas estão como lá; o PAIÁ não guarda
// o género, por isso o nome do comprador vai sem artigo («Marta S. pediu», não «A Marta pediu»).
import { MODE_LABEL } from '@/features/orders/labels';
import { STEPS } from '@/features/orders/order-text';
import type { OrderDetail, SellerCancelReason, StoreOrderSummary } from '@/features/orders/types';
import { formatDayTime } from '@/lib/format';

/** Os passos do V09: o vendedor «recebe» o pedido que o comprador «enviou». */
export const SELLER_STEPS = ['Recebido', ...STEPS.slice(1)] as const;

/** Um pedido novo há mais de 2 horas sobe e fica assinalado (V04c). */
export const STALE_MS = 2 * 60 * 60 * 1000;

export function isStale(createdAt: string, now: Date): boolean {
  return now.getTime() - new Date(createdAt).getTime() > STALE_MS;
}

/** «há 5 min», «há 2 horas»; depois de um dia, a data («Ontem, 16:00»). */
export function agoText(createdAt: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / 60_000));
  if (minutes < 1) return 'agora mesmo';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? 'há 1 hora' : `há ${hours} horas`;
  return formatDayTime(createdAt, now);
}

/** «Há 3 horas à espera.» (folha X03); só para os pedidos novos há mais de 2 horas. */
export function waitingText(createdAt: string, now: Date): string {
  const hours = Math.floor((now.getTime() - new Date(createdAt).getTime()) / 3_600_000);
  return hours >= 24 ? 'Há mais de um dia à espera.' : `Há ${hours} horas à espera.`;
}

/** «2 × Fatia de bolo» com um produto; «3 produtos» com vários. */
export function itemsText(o: StoreOrderSummary): string {
  if (o.itemCount === 1 && o.firstItemName) {
    return `${o.firstItemQuantity ?? 1} × ${o.firstItemName}`;
  }
  return o.itemCount === 1 ? '1 produto' : `${o.itemCount} produtos`;
}

/** A segunda linha de cada pedido na V07 (sem o total). */
export function rowDetail(o: StoreOrderSummary, now: Date): string {
  if (o.status === 'pending_seller') return `${MODE_LABEL[o.mode]} · ${agoText(o.createdAt, now)}`;
  if (o.status === 'accepted') {
    if (o.agreementStatus === 'seller_counter') return 'À espera do comprador (novo local)';
    if (o.agreementStatus === 'buyer_proposed') return 'O comprador propôs outro local';
    return o.preferredAt
      ? `Local combinado · ${formatDayTime(o.preferredAt, now)}`
      : 'Local combinado · o mais cedo possível';
  }
  if (o.status === 'ready_for_handover' || o.status === 'delivered') {
    return o.preferredAt
      ? `${MODE_LABEL[o.mode]} · ${formatDayTime(o.preferredAt, now)}`
      : MODE_LABEL[o.mode];
  }
  return formatDayTime(o.createdAt, now);
}

/** A frase do cartão de estado (p-order__text) do V09. */
export function sellerStatusText(order: OrderDetail): string {
  const name = order.buyerDisplayName;
  switch (order.status) {
    case 'pending_seller':
      return `${name} espera que aceites ou rejeites.`;
    case 'accepted':
      if (order.agreementStatus === 'buyer_proposed') {
        return `${name} propôs outro local. Confirma ou propõe outro antes de marcares como pronto.`;
      }
      if (order.agreementStatus === 'seller_counter') {
        return `Propuseste outro local. Esperas que ${name} aceite ou proponha outro.`;
      }
      return 'O local está combinado. Quando tiveres o produto contigo, marca como pronto.';
    case 'ready_for_handover':
      return 'O pedido está pronto. Entrega-o no local combinado e marca como entregue.';
    case 'delivered':
      return `Marcaste o pedido como entregue. ${name} confirma a receção, ou o pedido fica concluído sozinho ao fim de 2 dias.`;
    case 'completed':
      return order.completedBy === 'auto'
        ? 'O pedido ficou concluído automaticamente 2 dias depois da entrega.'
        : `${name} confirmou que recebeu o pedido.`;
    case 'rejected':
      return 'Rejeitaste este pedido. O stock voltou para a loja.';
    case 'cancelled':
      if (order.cancelledBy === 'seller') return 'Cancelaste o pedido na entrega.';
      if (order.cancelledBy === 'buyer') return `${name} cancelou o pedido.`;
      if (order.cancelledBy === 'admin')
        return 'A equipa do PAIÁ cancelou este pedido. O stock voltou para a loja.';
      return 'O pedido foi cancelado.';
  }
}

/** Os motivos do V09b, com o nome do comprador. */
export function cancelReasons(
  name: string,
): ReadonlyArray<{ value: SellerCancelReason; title: string; description: string }> {
  return [
    {
      value: 'buyer_no_show',
      title: `${name} não apareceu`,
      description: 'Esperaste no local combinado.',
    },
    {
      value: 'buyer_gave_up',
      title: `${name} desistiu`,
      description: 'Disse que já não quer, na hora da entrega.',
    },
  ];
}

/** O motivo de um pedido fechado, visto pelo vendedor. */
export function sellerClosedReason(order: OrderDetail): string | null {
  if (order.status === 'rejected') return order.rejectedReason?.trim() || null;
  if (order.status !== 'cancelled') return null;
  const code = order.cancelledBy === 'seller' ? order.cancelReasonCode : null;
  const title = code
    ? `${cancelReasons(order.buyerDisplayName).find((r) => r.value === code)?.title}.`
    : null;
  return (
    [title, order.cancelReasonText].filter((p): p is string => !!p && p.trim() !== '').join(' ') ||
    null
  );
}
