// Tipos das notificações na aplicação. O texto é feito no cliente a partir do tipo (Task 11).
import type { Database } from '@/types/database';

export type NotificationType = Database['public']['Enums']['notification_type'];

/** Uma linha de `list_my_notifications`. */
export interface AppNotification {
  id: string;
  type: NotificationType;
  /** Nulos nas notificações de loja (`store_approved`, `store_rejected`). */
  orderId: string | null;
  orderCode: string | null;
  /** O da notificação; nulo nas de pedido (a loja vem em `storeName`/`storeSlug`). */
  storeId: string | null;
  storeName: string | null;
  storeSlug: string | null;
  /** Verdadeiro quando a loja do pedido é de quem lê: o destino é o lado do vendedor. */
  forSeller: boolean;
  /** «Lia M.» nas de pedido; nulo nas de loja. */
  buyerDisplayName: string | null;
  /** O produto das notificações de produto (F4b1); nulo nas outras. */
  productId: string | null;
  productName: string | null;
  /** Quem cancelou, nas `order_cancelled` (F4b2: a equipa tem o seu texto); nulo nas outras. */
  orderCancelledBy: Database['public']['Enums']['order_party'] | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationCursor {
  createdAt: string;
  id: string;
}

export interface NotificationPage {
  items: AppNotification[];
  next: NotificationCursor | null;
}
