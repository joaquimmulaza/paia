// A frase de cada notificação (K04, folha X03), a dica por baixo e o destino. Os pedidos de quem
// lê como vendedor (`forSeller`) abrem o lado da loja; os do comprador, os seus pedidos.
import type { AppNotification } from './types';

export interface NotificationText {
  text: string;
  hint?: string;
  to: string;
}

export function notificationText(n: AppNotification): NotificationText {
  if (n.type === 'store_approved') {
    return { text: 'A tua loja foi aprovada.', hint: undefined, to: '/vender/loja' };
  }
  if (n.type === 'store_rejected') {
    return { text: 'A tua loja precisa de correções.', hint: undefined, to: '/vender/estado' };
  }
  // Moderação (F4b1).
  if (n.type === 'store_suspended') {
    return { text: 'A tua loja foi suspensa.', hint: 'Vê o motivo.', to: '/vender/estado' };
  }
  if (n.type === 'store_reactivated') {
    return { text: 'A tua loja foi reativada.', hint: undefined, to: '/vender/loja' };
  }
  if (n.type === 'report_resolved') {
    return { text: 'A tua denúncia foi analisada.', hint: undefined, to: '/notificacoes' };
  }
  if (n.type === 'product_hidden' || n.type === 'product_shown') {
    const name = n.productName ?? 'Um produto';
    const to = `/vender/produtos/${n.productId ?? ''}`;
    return n.type === 'product_hidden'
      ? { text: `A equipa do PAIÁ ocultou ${name}.`, hint: 'Vê o motivo no produto.', to }
      : { text: `${name} voltou a estar visível.`, hint: undefined, to };
  }

  const code = `#${n.orderCode ?? ''}`;
  const store = n.storeName ?? 'A loja';
  const to = n.forSeller ? `/vender/pedidos/${n.orderCode}` : `/pedidos/${n.orderCode}`;
  const done = (text: string, hint?: string): NotificationText => ({ text, hint, to });

  switch (n.type) {
    case 'order_new':
      return done(`Novo pedido ${code}.`, 'Aceita ou rejeita.');
    case 'order_accepted':
      return done(`${store} aceitou o teu pedido ${code}.`);
    case 'order_rejected':
      return done(`${store} rejeitou o pedido ${code}.`);
    case 'order_cancelled':
      return n.orderCancelledBy === 'admin'
        ? done(`A equipa do PAIÁ cancelou o pedido ${code}.`, 'Vê o motivo no pedido.')
        : done(`O pedido ${code} foi cancelado.`);
    case 'location_proposed':
      return n.forSeller
        ? done(
            `${n.buyerDisplayName ?? 'O comprador'} propôs outro local para o pedido ${code}.`,
            'Confirma ou propõe outro.',
          )
        : done(`${store} propôs outro local para o pedido ${code}.`, 'Responde para avançar.');
    case 'location_agreed':
      return done(`O local do pedido ${code} está combinado.`);
    case 'order_ready':
      return done(`O pedido ${code} está pronto.`);
    case 'order_delivered':
      return done(`${store} marcou o pedido ${code} como entregue.`, 'Confirma que recebeste.');
    case 'order_completed':
      // O comprador é convidado a avaliar; o pedido mostra «Avaliar esta compra» se ainda der.
      return done(
        `O pedido ${code} foi concluído.`,
        n.forSeller ? undefined : 'Avalia a tua compra.',
      );
    case 'review_received':
      return done(`${n.buyerDisplayName ?? 'O comprador'} avaliou o pedido ${code}.`);
  }
}
