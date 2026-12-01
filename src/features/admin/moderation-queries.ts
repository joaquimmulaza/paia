// Consultas da moderação (A02–A04). As chaves levam o id de quem tem sessão (ruling do F1);
// depois de uma ação, invalida-se tudo o que é da moderação e o catálogo (um produto oculto ou
// uma loja suspensa deixam de ser públicos).
import { useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { catalogKeys } from '@/features/catalog/queries';
import type { OrderCursor } from '@/features/orders/types';
import {
  countOpenReports,
  getReport,
  listAdminStores,
  listModerationProducts,
  listModerationReviews,
  listReports,
} from './moderation-api';
import type { AdminStore, ModerationFilter, ReportStatus } from './moderation-types';

export const moderationKeys = {
  all: ['me', 'admin', 'moderation'] as const,
  reports: (userId: string | null, status: ReportStatus) =>
    ['me', 'admin', 'moderation', userId, 'reports', status] as const,
  report: (userId: string | null, id: string) =>
    ['me', 'admin', 'moderation', userId, 'report', id] as const,
  openCount: (userId: string | null) =>
    ['me', 'admin', 'moderation', userId, 'open-count'] as const,
  stores: (userId: string | null, q: string, status: string) =>
    ['me', 'admin', 'moderation', userId, 'stores', q, status] as const,
  products: (userId: string | null, filter: ModerationFilter, q: string) =>
    ['me', 'admin', 'moderation', userId, 'products', filter, q] as const,
  reviews: (userId: string | null, filter: ModerationFilter) =>
    ['me', 'admin', 'moderation', userId, 'reviews', filter] as const,
};

const useUserId = () => useAuth().session?.user.id ?? null;

export function invalidateModeration(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
    queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  ]);
}

export function useReports(status: ReportStatus) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: moderationKeys.reports(userId, status),
    queryFn: ({ pageParam }) => listReports(status, pageParam),
    initialPageParam: undefined as OrderCursor | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

export function useReport(id: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: moderationKeys.report(userId, id ?? ''),
    queryFn: () => getReport(id ?? ''),
    enabled: id !== null,
  });
}

export function useOpenReportsCount() {
  const userId = useUserId();
  return useQuery({ queryKey: moderationKeys.openCount(userId), queryFn: countOpenReports });
}

export function useAdminStores(q: string, status: AdminStore['status'] | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: moderationKeys.stores(userId, q, status ?? 'all'),
    queryFn: () => listAdminStores({ q, status }),
  });
}

export function useModerationProducts(filter: ModerationFilter, q: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: moderationKeys.products(userId, filter, q),
    queryFn: () => listModerationProducts(filter, q),
  });
}

export function useModerationReviews(filter: ModerationFilter) {
  const userId = useUserId();
  return useQuery({
    queryKey: moderationKeys.reviews(userId, filter),
    queryFn: () => listModerationReviews(filter),
  });
}
