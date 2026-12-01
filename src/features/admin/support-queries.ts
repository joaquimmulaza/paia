// Consultas do suporte (A06). Os contactos nunca entram aqui: são uma ação com motivo
// (`getUserContacts`), não uma consulta que o TanStack Query possa repetir sozinho.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { catalogKeys } from '@/features/catalog/queries';
import {
  getSupportOrder,
  getSupportUser,
  listUserAccess,
  listUserOrders,
  searchOrders,
  searchUsers,
} from './support-api';

export const supportKeys = {
  all: ['me', 'admin', 'support'] as const,
  orders: (userId: string | null, q: string) =>
    ['me', 'admin', 'support', userId, 'orders', q] as const,
  order: (userId: string | null, code: string) =>
    ['me', 'admin', 'support', userId, 'order', code] as const,
  users: (userId: string | null, q: string) =>
    ['me', 'admin', 'support', userId, 'users', q] as const,
  userOrders: (userId: string | null, id: string) =>
    ['me', 'admin', 'support', userId, 'user-orders', id] as const,
  access: (userId: string | null, id: string) =>
    ['me', 'admin', 'support', userId, 'access', id] as const,
};

const useUserId = () => useAuth().session?.user.id ?? null;

export function invalidateSupport(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: supportKeys.all }),
    // Um pedido cancelado devolve o stock: o catálogo pode mudar.
    queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  ]);
}

export function useSupportOrders(q: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: supportKeys.orders(userId, q),
    queryFn: () => searchOrders(q),
    enabled: q.length > 0,
  });
}

export function useSupportOrder(code: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: supportKeys.order(userId, code ?? ''),
    queryFn: () => getSupportOrder(code ?? ''),
    enabled: code !== null,
  });
}

export function useSupportUsers(q: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: supportKeys.users(userId, q),
    queryFn: () => searchUsers(q),
    enabled: q.length >= 2,
  });
}

export function useSupportUser(id: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['me', 'admin', 'support', userId, 'user', id ?? ''] as const,
    queryFn: () => getSupportUser(id ?? ''),
    enabled: id !== null,
  });
}

export function useUserOrders(id: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: supportKeys.userOrders(userId, id ?? ''),
    queryFn: () => listUserOrders(id ?? ''),
    enabled: id !== null,
  });
}

export function useUserAccess(id: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: supportKeys.access(userId, id ?? ''),
    queryFn: () => listUserAccess(id ?? ''),
    enabled: id !== null,
  });
}
