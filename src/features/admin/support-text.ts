// Textos do suporte (A06): o histórico do pedido na terceira pessoa (a equipa não é nenhuma
// das partes) e os rótulos do vínculo e do papel.
import type { OrderEvent } from '@/features/orders/types';
import type { SupportUserOrder } from './support-types';

export function supportHistoryLine(event: OrderEvent): string | null {
  const buyer = event.actorRole === 'buyer';
  switch (event.type) {
    case 'created':
      return 'O comprador enviou o pedido.';
    case 'accepted':
      return 'O vendedor aceitou o pedido.';
    case 'rejected':
      return 'O vendedor rejeitou o pedido.';
    case 'location_proposed':
      return buyer ? 'O comprador propôs outro local.' : 'O vendedor propôs outro local.';
    case 'location_agreed':
      return buyer ? 'O comprador aceitou o local.' : 'O vendedor confirmou o local.';
    case 'ready':
      return 'O vendedor marcou o pedido como pronto.';
    case 'delivered':
      return 'O vendedor marcou o pedido como entregue.';
    case 'completed':
      return buyer
        ? 'O comprador confirmou que recebeu o pedido.'
        : 'O pedido ficou concluído automaticamente.';
    case 'cancelled':
      if (buyer) return 'O comprador cancelou o pedido.';
      if (event.actorRole === 'seller') return 'O vendedor cancelou o pedido.';
      if (event.actorRole === 'admin') return 'A equipa do PAIÁ cancelou o pedido.';
      return 'O pedido foi cancelado.';
    default:
      return null;
  }
}

export { AFFILIATION_LABEL } from '@/features/auth/labels';

export const ROLE_LABEL: Record<SupportUserOrder['role'], string> = {
  bought: 'Comprou',
  sold: 'Vendeu',
};
