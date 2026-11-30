// Notificações em tempo real: um canal por conta, só com os INSERT da própria conta. Os DELETE
// não passam pelo filtro de RLS do Realtime, por isso não se ouvem. Cada notificação nova
// refresca as notificações e os pedidos (o estado do pedido mudou).
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { orderKeys } from '@/features/orders/queries';
import { supabase } from '@/lib/supabase';
import { notificationKeys } from './queries';

/** Montado uma vez (Task 11). Ao mudar de conta ou ao sair, o canal anterior é removido. */
export function useNotificationsRealtime(userId: string | undefined): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
          void queryClient.invalidateQueries({ queryKey: orderKeys.all });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}
