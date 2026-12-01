// Camada de dados dos pedidos. A segurança está na base (funções security definer que filtram
// por auth.uid()); aqui só se chama, se converte para camelCase e se traduz a falha. Os erros
// usam os textos do pedido (INVALID_TRANSITION e STALE_PROPOSAL → «Este pedido mudou.»).
import { exec, RpcError, rows, toIsoInstant } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type {
  AcceptInput,
  AgreementStatus,
  CompletedBy,
  Contacts,
  DeliveryMode,
  MyOrdersFilter,
  OrderActor,
  OrderCursor,
  OrderDetail,
  OrderParty,
  OrderStatus,
  OrderSummary,
  Page,
  ProposalInput,
  SellerCancelReason,
  StoreOrderCounts,
  StoreOrderSummary,
  StoreOrdersFilter,
} from './types';

export const PAGE_SIZE = 20;

type Request = Parameters<typeof exec>[0];
const run = (request: Request) => exec(request, 'order');

/** Pede uma linha a mais para saber se há outra página (a base aceita até 50). */
function pageArgs(cursor?: OrderCursor) {
  return {
    p_limit: PAGE_SIZE + 1,
    ...(cursor ? { p_cursor_at: cursor.createdAt, p_cursor_id: cursor.id } : {}),
  };
}

function toPage<R, T extends { id: string; createdAt: string }>(
  data: unknown,
  map: (r: R) => T,
): Page<T> {
  const all = rows<R>(data);
  const items = all.slice(0, PAGE_SIZE).map(map);
  const last = items[items.length - 1];
  return {
    items,
    next: last && all.length > PAGE_SIZE ? { createdAt: last.createdAt, id: last.id } : null,
  };
}

// --- Listas e contagens -----------------------------------------------------------------

interface MyOrderRow {
  id: string;
  code: string;
  status: OrderStatus;
  agreement_status: AgreementStatus;
  store_name: string;
  store_slug: string;
  total_kz: number;
  item_count: number;
  mode: DeliveryMode;
  building: string | null;
  room: string | null;
  meeting_point: string | null;
  needs_action: boolean;
  can_review?: boolean;
  created_at: string;
  checkout_group_id: string;
}

export async function listMyOrders(
  filter: MyOrdersFilter,
  cursor?: OrderCursor,
): Promise<Page<OrderSummary>> {
  const data = await run(() =>
    supabase.rpc('list_my_orders', { p_filter: filter, ...pageArgs(cursor) }),
  );
  return toPage<MyOrderRow, OrderSummary>(data, (r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    agreementStatus: r.agreement_status,
    storeName: r.store_name,
    storeSlug: r.store_slug,
    totalKz: r.total_kz,
    itemCount: r.item_count,
    mode: r.mode,
    building: r.building ?? null,
    room: r.room ?? null,
    meetingPoint: r.meeting_point ?? null,
    needsAction: r.needs_action,
    canReview: r.can_review ?? false,
    createdAt: r.created_at,
    checkoutGroupId: r.checkout_group_id,
  }));
}

interface StoreOrderRow {
  id: string;
  code: string;
  status: OrderStatus;
  agreement_status: AgreementStatus;
  buyer_display_name: string;
  total_kz: number;
  item_count: number;
  first_item_name: string | null;
  first_item_quantity: number | null;
  mode: DeliveryMode;
  preferred_at: string | null;
  created_at: string;
}

/** `new` vem do mais antigo para o mais recente; `active` e `done` ao contrário. */
export async function listStoreOrders(
  filter: StoreOrdersFilter,
  cursor?: OrderCursor,
): Promise<Page<StoreOrderSummary>> {
  const data = await run(() =>
    supabase.rpc('list_store_orders', { p_filter: filter, ...pageArgs(cursor) }),
  );
  return toPage<StoreOrderRow, StoreOrderSummary>(data, (r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    agreementStatus: r.agreement_status,
    buyerDisplayName: r.buyer_display_name,
    totalKz: r.total_kz,
    itemCount: r.item_count,
    firstItemName: r.first_item_name ?? null,
    firstItemQuantity: r.first_item_quantity ?? null,
    mode: r.mode,
    preferredAt: r.preferred_at ?? null,
    createdAt: r.created_at,
  }));
}

export async function countStoreOrders(): Promise<StoreOrderCounts> {
  const [row] = rows<{ new_count: number; active_count: number; stale_new_count: number }>(
    await run(() => supabase.rpc('count_store_orders')),
  );
  return {
    newCount: row?.new_count ?? 0,
    activeCount: row?.active_count ?? 0,
    staleNewCount: row?.stale_new_count ?? 0,
  };
}

export async function countMyOrdersNeedingAction(): Promise<number> {
  return Number(await run(() => supabase.rpc('count_my_orders_needing_action'))) || 0;
}

// --- Detalhe ----------------------------------------------------------------------------

interface LocationJson {
  mode: DeliveryMode;
  building: string | null;
  room: string | null;
  meeting_point: string | null;
}

export interface OrderJson {
  id: string;
  code: string;
  status: OrderStatus;
  agreement_status: AgreementStatus;
  store: { name: string; slug: string };
  buyer_display_name: string;
  total_kz: number;
  created_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  completed_by: CompletedBy | null;
  cancelled_by: OrderParty | null;
  cancel_reason_code: SellerCancelReason | null;
  cancel_reason_text: string | null;
  rejected_reason: string | null;
  last_proposal_id: number | null;
  /** Ausente em `get_store_order`. */
  checkout_group_id?: string;
  items: { product_id: string; product_name: string; unit_price_kz: number; quantity: number }[];
  delivery: LocationJson & {
    preferred_at: string | null;
    notes: string | null;
    agreed_at: string | null;
  };
  proposals: (LocationJson & {
    id: number;
    by_role: OrderParty;
    time_at: string | null;
    message: string | null;
    created_at: string;
  })[];
  events: { type: string; actor_role: OrderActor; created_at: string }[];
  review?: { rating: number; comment: string | null; created_at: string } | null;
  review_deadline?: string | null;
  report_deadline?: string | null;
}

const location = (l: LocationJson) => ({
  mode: l.mode,
  building: l.building ?? null,
  room: l.room ?? null,
  meetingPoint: l.meeting_point ?? null,
});

export function toOrder(o: OrderJson): OrderDetail {
  return {
    id: o.id,
    code: o.code,
    status: o.status,
    agreementStatus: o.agreement_status,
    store: { name: o.store.name, slug: o.store.slug },
    buyerDisplayName: o.buyer_display_name,
    totalKz: o.total_kz,
    createdAt: o.created_at,
    acceptedAt: o.accepted_at ?? null,
    readyAt: o.ready_at ?? null,
    deliveredAt: o.delivered_at ?? null,
    completedAt: o.completed_at ?? null,
    cancelledAt: o.cancelled_at ?? null,
    completedBy: o.completed_by ?? null,
    cancelledBy: o.cancelled_by ?? null,
    cancelReasonCode: o.cancel_reason_code ?? null,
    cancelReasonText: o.cancel_reason_text ?? null,
    rejectedReason: o.rejected_reason ?? null,
    lastProposalId: o.last_proposal_id ?? null,
    checkoutGroupId: o.checkout_group_id ?? null,
    review: o.review
      ? {
          rating: o.review.rating,
          comment: o.review.comment ?? null,
          createdAt: o.review.created_at,
        }
      : null,
    reviewDeadline: o.review_deadline ?? null,
    reportDeadline: o.report_deadline ?? null,
    items: (o.items ?? []).map((i) => ({
      productId: i.product_id,
      productName: i.product_name,
      unitPriceKz: i.unit_price_kz,
      quantity: i.quantity,
    })),
    delivery: {
      ...location(o.delivery),
      preferredAt: o.delivery.preferred_at ?? null,
      notes: o.delivery.notes ?? null,
      agreedAt: o.delivery.agreed_at ?? null,
    },
    proposals: (o.proposals ?? []).map((p) => ({
      ...location(p),
      id: p.id,
      byRole: p.by_role,
      timeAt: p.time_at ?? null,
      message: p.message ?? null,
      createdAt: p.created_at,
    })),
    events: (o.events ?? []).map((e) => ({
      type: e.type,
      actorRole: e.actor_role,
      createdAt: e.created_at,
    })),
  };
}

/** `null` quando o pedido não existe ou não é de quem chama (NOT_FOUND). */
async function readOrder(request: Request): Promise<OrderDetail | null> {
  let data: unknown;
  try {
    data = await run(request);
  } catch (e) {
    if (e instanceof RpcError && e.code === 'NOT_FOUND') return null;
    throw e;
  }
  return data ? toOrder(data as OrderJson) : null;
}

export function getMyOrder(code: string): Promise<OrderDetail | null> {
  return readOrder(() => supabase.rpc('get_my_order', { p_code: code }));
}

export function getStoreOrder(code: string): Promise<OrderDetail | null> {
  return readOrder(() => supabase.rpc('get_store_order', { p_code: code }));
}

/** O contacto da outra parte; fora dos estados com contacto dá NOT_ALLOWED. */
export async function getOrderContacts(orderId: string): Promise<Contacts | null> {
  const [row] = rows<{ first_name: string; phone: string }>(
    await run(() => supabase.rpc('get_order_contacts', { p_order_id: orderId })),
  );
  return row ? { firstName: row.first_name, phone: row.phone } : null;
}

// --- Transições -------------------------------------------------------------------------

/** O JSON de `validate_delivery`, com a hora em `toISOString()` (o servidor exige o fuso). */
export function proposalJson(p: ProposalInput): Json {
  return {
    mode: p.mode,
    building: p.building,
    room: p.room,
    meeting_point: p.meetingPoint,
    preferred_at: toIsoInstant(p.preferredAt),
    message: p.message,
  };
}

/** Confirmar o local exige o id da proposta vista; contrapor manda a proposta nova. */
export async function acceptOrder(orderId: string, input: AcceptInput): Promise<void> {
  const args = input.confirm
    ? { p_order_id: orderId, p_confirm: true, p_expected_proposal_id: input.expectedProposalId }
    : {
        p_order_id: orderId,
        p_confirm: false,
        p_proposal: proposalJson(input.proposal),
        ...(input.expectedProposalId !== undefined
          ? { p_expected_proposal_id: input.expectedProposalId }
          : {}),
      };
  await run(() => supabase.rpc('accept_order', args));
}

export async function rejectOrder(orderId: string, reason?: string): Promise<void> {
  await run(() => supabase.rpc('reject_order', { p_order_id: orderId, p_reason: reason }));
}

export async function cancelOrderAsBuyer(orderId: string, reason?: string): Promise<void> {
  await run(() => supabase.rpc('cancel_order_as_buyer', { p_order_id: orderId, p_reason: reason }));
}

export async function cancelOrderAsSeller(
  orderId: string,
  reasonCode: SellerCancelReason,
  reasonText?: string,
): Promise<void> {
  await run(() =>
    supabase.rpc('cancel_order_as_seller', {
      p_order_id: orderId,
      p_reason_code: reasonCode,
      p_reason_text: reasonText,
    }),
  );
}

export async function proposeLocation(orderId: string, proposal: ProposalInput): Promise<void> {
  const p_proposal = proposalJson(proposal);
  await run(() => supabase.rpc('propose_location', { p_order_id: orderId, p_proposal }));
}

/** O comprador aceita a contraproposta que viu (`expectedProposalId`). */
export async function agreeLocation(orderId: string, expectedProposalId: number): Promise<void> {
  await run(() =>
    supabase.rpc('agree_location', {
      p_order_id: orderId,
      p_expected_proposal_id: expectedProposalId,
    }),
  );
}

/** O vendedor confirma a proposta do comprador que viu (`expectedProposalId`). */
export async function confirmLocation(orderId: string, expectedProposalId: number): Promise<void> {
  await run(() =>
    supabase.rpc('confirm_location', {
      p_order_id: orderId,
      p_expected_proposal_id: expectedProposalId,
    }),
  );
}

export async function markReady(orderId: string): Promise<void> {
  await run(() => supabase.rpc('mark_ready', { p_order_id: orderId }));
}

export async function markDelivered(orderId: string): Promise<void> {
  await run(() => supabase.rpc('mark_delivered', { p_order_id: orderId }));
}

export async function confirmReceived(orderId: string): Promise<void> {
  await run(() => supabase.rpc('confirm_received', { p_order_id: orderId }));
}
