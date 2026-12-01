// Tipos do cliente para os pedidos, em camelCase. Os nomes dos estados vêm da base.
import type { Database } from '@/types/database';

type Enums = Database['public']['Enums'];

export type OrderStatus = Enums['order_status'];
export type AgreementStatus = Enums['agreement_status'];
export type DeliveryMode = Enums['delivery_mode'];
export type OrderParty = Enums['order_party'];
export type OrderActor = Enums['order_actor'];
export type SellerCancelReason = Enums['seller_cancel_reason'];
export type CompletedBy = Enums['completed_by'];

export type MyOrdersFilter = 'active' | 'done';
export type StoreOrdersFilter = 'new' | 'active' | 'done';

export interface OrderCursor {
  createdAt: string;
  id: string;
}

export interface Page<T> {
  items: T[];
  next: OrderCursor | null;
}

/** Uma linha de `list_my_orders` (C10). */
export interface OrderSummary {
  id: string;
  code: string;
  status: OrderStatus;
  agreementStatus: AgreementStatus;
  storeName: string;
  storeSlug: string;
  totalKz: number;
  /** Produtos diferentes, não a soma das quantidades (Ruling 42). */
  itemCount: number;
  mode: DeliveryMode;
  /** O local atual (para `locationSummary`); nulos fora da modalidade. */
  building: string | null;
  room: string | null;
  meetingPoint: string | null;
  /** `delivered`, ou `accepted` com `seller_counter` (Ruling 43). */
  needsAction: boolean;
  /** Concluído há menos de 30 dias e ainda sem avaliação (F4a). */
  canReview: boolean;
  createdAt: string;
  checkoutGroupId: string;
}

/** Uma linha de `list_store_orders` (V07). Sem telefone nem id do comprador. */
export interface StoreOrderSummary {
  id: string;
  code: string;
  status: OrderStatus;
  agreementStatus: AgreementStatus;
  buyerDisplayName: string;
  totalKz: number;
  itemCount: number;
  /** Nulos num pedido sem itens. */
  firstItemName: string | null;
  firstItemQuantity: number | null;
  mode: DeliveryMode;
  preferredAt: string | null;
  createdAt: string;
}

export interface StoreOrderCounts {
  newCount: number;
  activeCount: number;
  /** Pendentes há mais de 2 horas. */
  staleNewCount: number;
}

/** O local, sem a hora: o que `locationSummary` mostra. */
export interface Location {
  mode: DeliveryMode;
  building: string | null;
  room: string | null;
  meetingPoint: string | null;
}

export interface OrderItem {
  productId: string;
  productName: string;
  unitPriceKz: number;
  quantity: number;
}

/** O local atual do pedido. */
export interface OrderDelivery extends Location {
  preferredAt: string | null;
  notes: string | null;
  agreedAt: string | null;
}

export interface DeliveryProposal extends Location {
  /** Vai em `p_expected_proposal_id` ao confirmar esta proposta. */
  id: number;
  byRole: OrderParty;
  timeAt: string | null;
  message: string | null;
  createdAt: string;
}

export interface OrderEvent {
  type: string;
  actorRole: OrderActor;
  createdAt: string;
}

/** `get_my_order` / `get_store_order` (C11–C13, V08, V09). */
export interface OrderDetail {
  id: string;
  code: string;
  status: OrderStatus;
  agreementStatus: AgreementStatus;
  store: { name: string; slug: string };
  buyerDisplayName: string;
  totalKz: number;
  createdAt: string;
  acceptedAt: string | null;
  readyAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  completedBy: CompletedBy | null;
  cancelledBy: OrderParty | null;
  cancelReasonCode: SellerCancelReason | null;
  cancelReasonText: string | null;
  rejectedReason: string | null;
  /** O id da última proposta (o maior), `null` sem propostas. */
  lastProposalId: number | null;
  /** Só do lado do comprador; `null` do lado da loja. */
  checkoutGroupId: string | null;
  items: OrderItem[];
  delivery: OrderDelivery;
  /** Por id, da mais antiga para a mais recente. */
  proposals: DeliveryProposal[];
  events: OrderEvent[];
  /** A avaliação do comprador (F4a), `null` sem avaliação. */
  review: OrderReview | null;
  /** Até quando o comprador pode avaliar (30 dias depois da conclusão); `null` se não concluído. */
  reviewDeadline: string | null;
  /** Até quando se denuncia a partir do pedido; `null` em curso (sem limite). */
  reportDeadline: string | null;
}

export interface OrderReview {
  rating: number;
  comment: string | null;
  createdAt: string;
}

/** O contacto da outra parte (`accepted`, `ready_for_handover` e `delivered`). */
export interface Contacts {
  firstName: string;
  phone: string;
}

/** Uma proposta de local (C11b, V08): o mesmo JSON que o checkout valida. */
export interface ProposalInput extends Location {
  /** ISO com fuso (de `timeOptions`/`customTimeToIso`); `null` = «O mais cedo possível». */
  preferredAt: string | null;
  message: string | null;
}

/** `accept_order`: confirmar exige o id da proposta que o vendedor viu (Ruling 36). */
export type AcceptInput =
  | { confirm: true; expectedProposalId: number }
  | { confirm: false; proposal: ProposalInput; expectedProposalId?: number };
