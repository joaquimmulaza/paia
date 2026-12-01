// Tipos do suporte (A06): pedidos, pessoas e contactos.
import type { OrderDetail, OrderStatus } from '@/features/orders/types';
import type { Database } from '@/types/database';

export interface SupportOrderSummary {
  id: string;
  code: string;
  buyerName: string;
  storeName: string;
  totalKz: number;
  status: OrderStatus;
  createdAt: string;
}

/** O pedido visto pela equipa: sem telefones, com as pessoas para ligar ao A06c. */
export type SupportOrder = OrderDetail & {
  buyerId: string;
  ownerId: string;
  canCancel: boolean;
};

export interface CancelOrderInput {
  orderId: string;
  reason: string;
  expectedStatus: OrderStatus;
}

export type Affiliation = Database['public']['Enums']['affiliation'];
export type StoreStatus = Database['public']['Enums']['store_status'];

export interface SupportUser {
  id: string;
  shortName: string;
  affiliation: Affiliation;
  storeName: string | null;
  storeStatus: StoreStatus | null;
  ordersCount: number;
  /** Só em `getSupportUser` (o detalhe). */
  createdAt?: string;
}

export interface SupportUserOrder {
  code: string;
  role: 'bought' | 'sold';
  status: OrderStatus;
  totalKz: number;
  createdAt: string;
}

export interface UserContacts {
  fullName: string;
  email: string | null;
  phone: string | null;
  affiliation: Affiliation;
  academic: { course: string; curricularYear: string; shift: string; classGroup: string } | null;
}

export interface AccessEntry {
  adminName: string | null;
  reason: string;
  createdAt: string;
}
