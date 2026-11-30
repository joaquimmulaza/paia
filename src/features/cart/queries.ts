// Chaves e hooks do carrinho. Mudar o carrinho invalida `['cart']`; o checkout também os
// pedidos (novos) e o catálogo (o stock mudou).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogKeys } from '@/features/catalog/queries';
import { orderKeys } from '@/features/orders/queries';
import { addToCart, createCheckout, getMyCart, removeFromCart, setCartQuantity } from './api';
import type { DeliveryInput } from './types';

export const cartKeys = {
  all: ['cart'] as const,
};

/**
 * Só com sessão (`enabled`): o visitante não tem carrinho. O C08 desliga `refetchOnWindowFocus`:
 * o que mostra é o que envia.
 */
export function useCart(options: { enabled?: boolean; refetchOnWindowFocus?: boolean } = {}) {
  return useQuery({
    queryKey: cartKeys.all,
    queryFn: getMyCart,
    enabled: options.enabled,
    refetchOnWindowFocus: options.refetchOnWindowFocus,
  });
}

function useCartMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: cartKeys.all }),
  });
}

// Sempre por uma seta: o TanStack passa um segundo argumento (o contexto) que a api não espera.
export const useAddToCart = () =>
  useCartMutation((v: { productId: string; quantity?: number }) =>
    addToCart(v.productId, v.quantity),
  );
export const useSetCartQuantity = () =>
  useCartMutation((v: { productId: string; quantity: number }) =>
    setCartQuantity(v.productId, v.quantity),
  );
export const useRemoveFromCart = () =>
  useCartMutation((productId: string) => removeFromCart(productId));

/** Bem ou mal (pode ter passado antes de uma falha de rede), refresca o carrinho, os pedidos e o catálogo. */
export function useCreateCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { requestId: string; deliveries: DeliveryInput[] }) =>
      createCheckout(v.requestId, v.deliveries),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: cartKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderKeys.all }),
        queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
      ]),
  });
}
