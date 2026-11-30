// Chaves e hooks das notificações. Ao trocar de conta, o `Providers` limpa a cache inteira.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { countUnreadNotifications, listMyNotifications, markNotificationsRead } from './api';
import type { NotificationCursor } from './types';

export const notificationKeys = {
  all: ['notifications'] as const,
  list: () => ['notifications', 'list'] as const,
  unread: () => ['notifications', 'unread'] as const,
};

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(),
    queryFn: ({ pageParam }) => listMyNotifications(pageParam),
    initialPageParam: undefined as NotificationCursor | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

/** O contador do sino; só com sessão (`enabled`). */
export function useUnreadNotifications(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: notificationKeys.unread(),
    queryFn: countUnreadNotifications,
    enabled: options.enabled,
  });
}

/** `null` marca todas. */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[] | null) => markNotificationsRead(ids),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
