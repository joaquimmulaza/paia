// Moderação (A02, A03, A04). As funções da base verificam `is_admin`, trancam o alvo e aplicam
// a ação, o registo e os avisos numa transação: aqui só se chama e se converte. Os erros são
// `RpcError` (com o código) e usam os textos da moderação.
import { exec, rows } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { OrderCursor, Page } from '@/features/orders/types';
import type {
  AdminStore,
  ModerateInput,
  ModerationFilter,
  ModerationProduct,
  ModerationReview,
  ReportDetail,
  ReportStatus,
  ReportSummary,
  ResolveReportInput,
  SuspensionInput,
} from './moderation-types';

export const REPORTS_PAGE_SIZE = 20;

type Request = Parameters<typeof exec>[0];
const run = (request: Request) => exec(request, 'moderation');
const text = (v: string | undefined) => (v?.trim() ? v : undefined);

interface ReportRow {
  id: string;
  target_kind: ReportSummary['targetKind'];
  target_label: string;
  store_name: string | null;
  order_code: string | null;
  reason: ReportSummary['reason'];
  created_at: string;
  resolution_code: ReportSummary['resolutionCode'];
  resolved_at: string | null;
}

export async function listReports(
  status: ReportStatus,
  cursor?: OrderCursor,
): Promise<Page<ReportSummary>> {
  const data = await run(() =>
    supabase.rpc('admin_list_reports', {
      p_status: status,
      p_limit: REPORTS_PAGE_SIZE + 1,
      ...(cursor ? { p_cursor_at: cursor.createdAt, p_cursor_id: cursor.id } : {}),
    }),
  );
  const all = rows<ReportRow>(data);
  const items = all.slice(0, REPORTS_PAGE_SIZE).map((r) => ({
    id: r.id,
    targetKind: r.target_kind,
    targetLabel: r.target_label,
    storeName: r.store_name ?? null,
    orderCode: r.order_code ?? null,
    reason: r.reason,
    createdAt: r.created_at,
    resolutionCode: r.resolution_code ?? null,
    resolvedAt: r.resolved_at ?? null,
  }));
  const last = items[items.length - 1];
  return {
    items,
    next:
      last && all.length > REPORTS_PAGE_SIZE ? { createdAt: last.createdAt, id: last.id } : null,
  };
}

interface ReportJson {
  id: string;
  target_kind: ReportDetail['targetKind'];
  target_label: string;
  product_id: string | null;
  review_id: string | null;
  store: ReportDetail['store'];
  product_status: ReportDetail['productStatus'];
  review: ReportDetail['review'];
  order: ReportDetail['order'];
  reason: ReportDetail['reason'];
  description: string | null;
  created_at: string;
  status: ReportDetail['status'];
  resolution_code: ReportDetail['resolutionCode'];
  internal_note: string | null;
  resolved_at: string | null;
  resolved_by_name: string | null;
  others_open: number;
  context_open: number;
}

export async function getReport(id: string): Promise<ReportDetail> {
  const r = (await run(() => supabase.rpc('admin_get_report', { p_id: id }))) as ReportJson;
  return {
    id: r.id,
    targetKind: r.target_kind,
    targetLabel: r.target_label,
    productId: r.product_id ?? null,
    reviewId: r.review_id ?? null,
    store: r.store ?? null,
    productStatus: r.product_status ?? null,
    review: r.review ?? null,
    order: r.order ?? null,
    reason: r.reason,
    description: r.description ?? null,
    createdAt: r.created_at,
    status: r.status,
    resolutionCode: r.resolution_code ?? null,
    internalNote: r.internal_note ?? null,
    resolvedAt: r.resolved_at ?? null,
    resolvedByName: r.resolved_by_name ?? null,
    othersOpen: Number(r.others_open) || 0,
    contextOpen: Number(r.context_open) || 0,
  };
}

/** Decide a denúncia (e as abertas do mesmo alvo). Devolve quantas fechou. */
export async function resolveReport(input: ResolveReportInput): Promise<number> {
  const data = await run(() =>
    supabase.rpc('admin_resolve_report', {
      p_id: input.id,
      p_resolution: input.resolution,
      p_owner_reason: text(input.ownerReason),
      p_suspension_reason: input.suspensionReason,
      p_internal_note: text(input.internalNote),
    }),
  );
  return Number(data) || 0;
}

export async function countOpenReports(): Promise<number> {
  return Number(await run(() => supabase.rpc('admin_count_open_reports'))) || 0;
}

interface StoreRow {
  id: string;
  name: string;
  slug: string;
  owner_name: string;
  products_count: number;
  orders_30d: number;
  status: AdminStore['status'];
  open_reports: number;
}

export async function listAdminStores(f: {
  q?: string;
  status?: AdminStore['status'];
}): Promise<AdminStore[]> {
  const data = await run(() =>
    supabase.rpc('admin_list_stores', { p_q: text(f.q), p_status: f.status }),
  );
  return rows<StoreRow>(data).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    ownerName: r.owner_name,
    productsCount: r.products_count,
    orders30d: r.orders_30d,
    status: r.status,
    openReports: r.open_reports,
  }));
}

export async function setStoreSuspension(input: SuspensionInput): Promise<AdminStore['status']> {
  const data = await run(() =>
    supabase.rpc('admin_set_store_suspension', {
      p_store_id: input.storeId,
      p_suspended: input.suspended,
      p_reason: input.reason,
      p_note: text(input.note),
      p_expected_status: input.expectedStatus,
    }),
  );
  return data as AdminStore['status'];
}

interface ProductRow {
  id: string;
  name: string;
  store_name: string;
  price_kz: number;
  moderation_status: ModerationProduct['moderationStatus'];
  moderation_reason: string | null;
  open_reports: number;
  top_reason: ModerationProduct['topReason'];
}

export async function listModerationProducts(
  filter: ModerationFilter,
  q?: string,
): Promise<ModerationProduct[]> {
  const data = await run(() =>
    supabase.rpc('admin_list_moderation_products', { p_filter: filter, p_q: text(q) }),
  );
  return rows<ProductRow>(data).map((r) => ({
    id: r.id,
    name: r.name,
    storeName: r.store_name,
    priceKz: r.price_kz,
    moderationStatus: r.moderation_status,
    moderationReason: r.moderation_reason ?? null,
    openReports: r.open_reports,
    topReason: r.top_reason ?? null,
  }));
}

export async function moderateProduct(input: ModerateInput): Promise<void> {
  await run(() =>
    supabase.rpc('admin_moderate_product', {
      p_id: input.id,
      p_status: input.status,
      p_reason: text(input.reason),
      p_note: text(input.note),
    }),
  );
}

interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  store_name: string;
  created_at: string;
  moderation_status: ModerationReview['moderationStatus'];
  moderation_reason: string | null;
  open_reports: number;
}

export async function listModerationReviews(filter: ModerationFilter): Promise<ModerationReview[]> {
  const data = await run(() => supabase.rpc('admin_list_moderation_reviews', { p_filter: filter }));
  return rows<ReviewRow>(data).map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment ?? null,
    storeName: r.store_name,
    createdAt: r.created_at,
    moderationStatus: r.moderation_status,
    moderationReason: r.moderation_reason ?? null,
    openReports: r.open_reports,
  }));
}

export async function moderateReview(input: ModerateInput): Promise<void> {
  await run(() =>
    supabase.rpc('admin_moderate_review', {
      p_id: input.id,
      p_status: input.status,
      p_reason: text(input.reason),
      p_note: text(input.note),
    }),
  );
}
