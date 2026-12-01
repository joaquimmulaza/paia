// Suporte (A06). As funções da base verificam `is_admin` e nunca devolvem contactos nas listas;
// os contactos só com motivo, e cada chamada fica registada. Os erros usam os textos do suporte.
import { toOrder, type OrderJson } from '@/features/orders/api';
import { MESSAGES } from '@/lib/errors';
import { exec, RpcError, rows } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type {
  AccessEntry,
  CancelOrderInput,
  SupportOrder,
  SupportOrderSummary,
  SupportUser,
  SupportUserOrder,
  UserContacts,
} from './support-types';

type Request = Parameters<typeof exec>[0];
const run = (request: Request) => exec(request, 'support');

interface OrderRow {
  id: string;
  code: string;
  buyer_name: string;
  store_name: string;
  total_kz: number;
  status: SupportOrderSummary['status'];
  created_at: string;
}

export async function searchOrders(q: string): Promise<SupportOrderSummary[]> {
  const data = await run(() => supabase.rpc('admin_search_orders', { p_q: q }));
  return rows<OrderRow>(data).map((r) => ({
    id: r.id,
    code: r.code,
    buyerName: r.buyer_name,
    storeName: r.store_name,
    totalKz: r.total_kz,
    status: r.status,
    createdAt: r.created_at,
  }));
}

type SupportOrderJson = OrderJson & { buyer_id: string; owner_id: string; can_cancel: boolean };

export async function getSupportOrder(code: string): Promise<SupportOrder> {
  const data = (await run(() =>
    supabase.rpc('admin_get_order', { p_code: code }),
  )) as unknown as SupportOrderJson;
  return {
    ...toOrder(data),
    buyerId: data.buyer_id,
    ownerId: data.owner_id,
    canCancel: data.can_cancel,
  };
}

export async function cancelOrder(input: CancelOrderInput): Promise<void> {
  await run(() =>
    supabase.rpc('admin_cancel_order', {
      p_order_id: input.orderId,
      p_reason: input.reason,
      p_expected_status: input.expectedStatus,
    }),
  );
}

interface UserRow {
  id: string;
  short_name: string;
  affiliation: SupportUser['affiliation'];
  store_name: string | null;
  store_status: SupportUser['storeStatus'];
  orders_count: number;
}

export async function searchUsers(q: string): Promise<SupportUser[]> {
  const data = await run(() => supabase.rpc('admin_search_users', { p_q: q }));
  return rows<UserRow>(data).map((r) => ({
    id: r.id,
    shortName: r.short_name,
    affiliation: r.affiliation,
    storeName: r.store_name,
    storeStatus: r.store_status,
    ordersCount: r.orders_count,
  }));
}

export async function getSupportUser(id: string): Promise<SupportUser> {
  const data = await run(() => supabase.rpc('admin_get_user', { p_user_id: id }));
  const r = rows<UserRow & { created_at: string }>(data)[0];
  if (!r) throw new RpcError(MESSAGES.generic, 'NOT_FOUND');
  return {
    id: r.id,
    shortName: r.short_name,
    affiliation: r.affiliation,
    storeName: r.store_name,
    storeStatus: r.store_status,
    ordersCount: r.orders_count,
    createdAt: r.created_at,
  };
}

interface UserOrderRow {
  code: string;
  role: SupportUserOrder['role'];
  status: SupportUserOrder['status'];
  total_kz: number;
  created_at: string;
}

export async function listUserOrders(userId: string): Promise<SupportUserOrder[]> {
  const data = await run(() => supabase.rpc('admin_list_user_orders', { p_user_id: userId }));
  return rows<UserOrderRow>(data).map((r) => ({
    code: r.code,
    role: r.role,
    status: r.status,
    totalKz: r.total_kz,
    createdAt: r.created_at,
  }));
}

interface ContactsJson {
  full_name: string;
  email: string | null;
  phone: string | null;
  affiliation: UserContacts['affiliation'];
  academic: { course: string; curricular_year: string; shift: string; class_group: string } | null;
}

/** Regista o acesso: chama-se só quando a pessoa da equipa confirma, nunca em cache. */
export async function getUserContacts(userId: string, reason: string): Promise<UserContacts> {
  const data = (await run(() =>
    supabase.rpc('admin_get_user_contacts', { p_user_id: userId, p_reason: reason }),
  )) as unknown as ContactsJson;
  return {
    fullName: data.full_name,
    email: data.email,
    phone: data.phone,
    affiliation: data.affiliation,
    academic: data.academic
      ? {
          course: data.academic.course,
          curricularYear: data.academic.curricular_year,
          shift: data.academic.shift,
          classGroup: data.academic.class_group,
        }
      : null,
  };
}

interface AccessRow {
  admin_name: string | null;
  reason: string;
  created_at: string;
}

export async function listUserAccess(userId: string): Promise<AccessEntry[]> {
  const data = await run(() => supabase.rpc('admin_list_user_access', { p_user_id: userId }));
  return rows<AccessRow>(data).map((r) => ({
    adminName: r.admin_name,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}
