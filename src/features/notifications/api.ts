// Camada de dados das notificações. A base só devolve e marca as de quem chama.
import { exec, rows } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type {
  AppNotification,
  NotificationCursor,
  NotificationPage,
  NotificationType,
} from './types';

export const PAGE_SIZE = 20;
/** O máximo de ids por chamada a `mark_notifications_read` (Ruling 51). */
export const MARK_BATCH = 200;

interface NotificationRow {
  id: string;
  type: NotificationType;
  order_id: string | null;
  order_code: string | null;
  store_id: string | null;
  store_name: string | null;
  product_id?: string | null;
  product_name?: string | null;
  order_cancelled_by?: AppNotification['orderCancelledBy'];
  store_slug: string | null;
  for_seller: boolean;
  buyer_display_name: string | null;
  read_at: string | null;
  created_at: string;
}

function toNotification(r: NotificationRow): AppNotification {
  return {
    id: r.id,
    type: r.type,
    orderId: r.order_id ?? null,
    orderCode: r.order_code ?? null,
    storeId: r.store_id ?? null,
    storeName: r.store_name ?? null,
    productId: r.product_id ?? null,
    productName: r.product_name ?? null,
    orderCancelledBy: r.order_cancelled_by ?? null,
    storeSlug: r.store_slug ?? null,
    forSeller: r.for_seller,
    buyerDisplayName: r.buyer_display_name ?? null,
    readAt: r.read_at ?? null,
    createdAt: r.created_at,
  };
}

/** Da mais recente para a mais antiga; pede uma linha a mais para saber se há outra página. */
export async function listMyNotifications(cursor?: NotificationCursor): Promise<NotificationPage> {
  const data = await exec(() =>
    supabase.rpc('list_my_notifications', {
      p_limit: PAGE_SIZE + 1,
      ...(cursor ? { p_cursor_at: cursor.createdAt, p_cursor_id: cursor.id } : {}),
    }),
  );
  const all = rows<NotificationRow>(data);
  const items = all.slice(0, PAGE_SIZE).map(toNotification);
  const last = items[items.length - 1];
  return {
    items,
    next: last && all.length > PAGE_SIZE ? { createdAt: last.createdAt, id: last.id } : null,
  };
}

export async function countUnreadNotifications(): Promise<number> {
  return Number(await exec(() => supabase.rpc('count_unread_notifications'))) || 0;
}

/**
 * Marca como lidas e devolve quantas mudaram. `null` marca todas; uma lista vai em lotes de
 * 200 (a base recusa mais com INVALID_INPUT).
 */
export async function markNotificationsRead(ids: string[] | null): Promise<number> {
  if (ids === null) {
    return Number(await exec(() => supabase.rpc('mark_notifications_read', {}))) || 0;
  }
  let marked = 0;
  for (let i = 0; i < ids.length; i += MARK_BATCH) {
    const p_ids = ids.slice(i, i + MARK_BATCH);
    marked += Number(await exec(() => supabase.rpc('mark_notifications_read', { p_ids }))) || 0;
  }
  return marked;
}
