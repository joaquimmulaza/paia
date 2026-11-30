import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useNotificationsRealtime } from '@/features/notifications/realtime';

/** Uma só nova tentativa: com a rede em baixo, o erro aparece em ~1 s em vez de ~7 s. */
export function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
}

/** Um só canal do Realtime para a conta com sessão; muda (e fecha o anterior) com a conta. */
function NotificationsRealtime() {
  const { session } = useAuth();
  useNotificationsRealtime(session?.user.id);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      {/* Ao mudar de conta, nada da anterior pode aparecer (por exemplo num aparelho partilhado,
          com a loja e os produtos do vendedor): a cache inteira é limpa. */}
      <AuthProvider onUserChange={() => queryClient.clear()}>
        <NotificationsRealtime />
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
