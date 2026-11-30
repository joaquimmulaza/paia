// Chaves e hooks dos pedidos. Todas as mutações invalidam `['orders']` e `['notifications']`
// (a transição cria uma notificação), também quando falham: um INVALID_TRANSITION relê o pedido.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { notificationKeys } from '@/features/notifications/queries';
import {
  acceptOrder,
  agreeLocation,
  cancelOrderAsBuyer,
  cancelOrderAsSeller,
  confirmLocation,
  confirmReceived,
  countMyOrdersNeedingAction,
  countStoreOrders,
  getMyOrder,
  getOrderContacts,
  getStoreOrder,
  listMyOrders,
  listStoreOrders,
  markDelivered,
  markReady,
  proposeLocation,
  rejectOrder,
} from './api';
import type {
  AcceptInput,
  MyOrdersFilter,
  OrderCursor,
  ProposalInput,
  SellerCancelReason,
  StoreOrdersFilter,
} from './types';

export const orderKeys = {
  all: ['orders'] as const,
  mine: (filter: MyOrdersFilter) => ['orders', 'mine', filter] as const,
  myOrder: (code: string) => ['orders', 'mine', 'detail', code] as const,
  needsAction: () => ['orders', 'mine', 'needs-action'] as const,
  store: (filter: StoreOrdersFilter) => ['orders', 'store', filter] as const,
  storeOrder: (code: string) => ['orders', 'store', 'detail', code] as const,
  storeCounts: () => ['orders', 'store', 'counts'] as const,
  contacts: (orderId: string) => ['orders', 'contacts', orderId] as const,
};

interface Enabled {
  enabled?: boolean;
}

export function useMyOrders(filter: MyOrdersFilter) {
  return useInfiniteQuery({
    queryKey: orderKeys.mine(filter),
    queryFn: ({ pageParam }) => listMyOrders(filter, pageParam),
    initialPageParam: undefined as OrderCursor | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

export function useStoreOrders(filter: StoreOrdersFilter) {
  return useInfiniteQuery({
    queryKey: orderKeys.store(filter),
    queryFn: ({ pageParam }) => listStoreOrders(filter, pageParam),
    initialPageParam: undefined as OrderCursor | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

/** Sem código, não pede nada. `null` = não encontrado. */
export function useMyOrder(code: string) {
  return useQuery({
    queryKey: orderKeys.myOrder(code),
    queryFn: () => getMyOrder(code),
    enabled: code !== '',
  });
}

export function useStoreOrder(code: string) {
  return useQuery({
    queryKey: orderKeys.storeOrder(code),
    queryFn: () => getStoreOrder(code),
    enabled: code !== '',
  });
}

export function useStoreOrderCounts(options: Enabled = {}) {
  return useQuery({
    queryKey: orderKeys.storeCounts(),
    queryFn: countStoreOrders,
    enabled: options.enabled,
  });
}

/** O contador de «Pedidos» na navegação; só com sessão (`enabled`). */
export function useMyOrdersNeedingAction(options: Enabled = {}) {
  return useQuery({
    queryKey: orderKeys.needsAction(),
    queryFn: countMyOrdersNeedingAction,
    enabled: options.enabled,
  });
}

/** Só nos estados com contacto (`enabled`); fora deles a base dá NOT_ALLOWED. */
export function useOrderContacts(orderId: string, options: Enabled = {}) {
  return useQuery({
    queryKey: orderKeys.contacts(orderId),
    queryFn: () => getOrderContacts(orderId),
    enabled: orderId !== '' && (options.enabled ?? true),
  });
}

function invalidateOrders(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: orderKeys.all }),
    queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  ]);
}

function useOrderMutation<TVars>(fn: (vars: TVars) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => invalidateOrders(queryClient),
  });
}

// Sempre por uma seta: o TanStack passa um segundo argumento (o contexto) que a api não espera.
export const useAcceptOrder = () =>
  useOrderMutation((v: { orderId: string; input: AcceptInput }) => acceptOrder(v.orderId, v.input));
export const useRejectOrder = () =>
  useOrderMutation((v: { orderId: string; reason?: string }) => rejectOrder(v.orderId, v.reason));
export const useCancelOrderAsBuyer = () =>
  useOrderMutation((v: { orderId: string; reason?: string }) =>
    cancelOrderAsBuyer(v.orderId, v.reason),
  );
export const useCancelOrderAsSeller = () =>
  useOrderMutation((v: { orderId: string; reasonCode: SellerCancelReason; reasonText?: string }) =>
    cancelOrderAsSeller(v.orderId, v.reasonCode, v.reasonText),
  );
export const useProposeLocation = () =>
  useOrderMutation((v: { orderId: string; proposal: ProposalInput }) =>
    proposeLocation(v.orderId, v.proposal),
  );
export const useAgreeLocation = () =>
  useOrderMutation((v: { orderId: string; expectedProposalId: number }) =>
    agreeLocation(v.orderId, v.expectedProposalId),
  );
export const useConfirmLocation = () =>
  useOrderMutation((v: { orderId: string; expectedProposalId: number }) =>
    confirmLocation(v.orderId, v.expectedProposalId),
  );
export const useMarkReady = () => useOrderMutation((orderId: string) => markReady(orderId));
export const useMarkDelivered = () => useOrderMutation((orderId: string) => markDelivered(orderId));
export const useConfirmReceived = () =>
  useOrderMutation((orderId: string) => confirmReceived(orderId));
