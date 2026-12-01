// Consultas das categorias na administração. Depois de uma mudança, invalida-se a lista da
// administração e o catálogo (os atalhos do Início e os filtros usam as categorias visíveis).
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { catalogKeys } from '@/features/catalog/queries';
import { listAdminCategories } from './categories-api';

export const categoryKeys = {
  all: ['me', 'admin', 'categories'] as const,
  list: (userId: string | null) => ['me', 'admin', 'categories', userId] as const,
};

export function useAdminCategories() {
  const userId = useAuth().session?.user.id ?? null;
  return useQuery({ queryKey: categoryKeys.list(userId), queryFn: listAdminCategories });
}

export function invalidateCategories(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: categoryKeys.all }),
    queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  ]);
}
