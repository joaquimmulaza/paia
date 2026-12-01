// «Adicionar» do catálogo (C01–C04): com sessão junta ao carrinho; sem sessão abre o C06 e
// guarda o produto para o juntar depois de entrar; num produto da própria loja não há botão.
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/AuthProvider';
import { getMyStore } from '@/features/seller/api';
import { sellerKeys } from '@/features/seller/queries';
import { MESSAGES } from '@/lib/errors';
import { CheckoutError } from './api';
import { SignInToBuySheet } from './components/SignInToBuySheet';
import { useAddToCart } from './queries';
import { savePendingAdd } from './storage';
import { ADDED_TO_CART, productErrorText } from './texts';

const TOAST_MS = 4000;

/** O texto de uma falha ao juntar ao carrinho, com o nome do produto quando serve. */
export function addErrorText(error: unknown, name: string): string {
  if (error instanceof CheckoutError) return productErrorText(error.code, name);
  return error instanceof Error && error.message ? error.message : MESSAGES.generic;
}

/**
 * O slug da loja de quem tem sessão (`undefined` sem loja, sem sessão ou ainda a carregar).
 * Partilha a cache de `useMyStore`; se não chegar a tempo, o servidor recusa com OWN_STORE.
 */
export function useOwnStoreSlug(): string | undefined {
  const { session } = useAuth();
  const store = useQuery({
    queryKey: sellerKeys.store(),
    queryFn: getMyStore,
    enabled: !!session,
  });
  return session ? store.data?.slug : undefined;
}

type Product = { id: string; name: string; storeSlug: string };

export function useAddToCartAction(product: Product): {
  /** Produto da própria loja: o ecrã não mostra «Adicionar». */
  hidden: boolean;
  adding: boolean;
  add: (quantity?: number) => void;
  /** A folha C06; o ecrã põe-na em qualquer sítio. */
  sheet: ReactNode;
} {
  const { session } = useAuth();
  const ownSlug = useOwnStoreSlug();
  const mutation = useAddToCart();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);

  function add(q = 1) {
    if (!session) {
      setQuantity(q);
      setSheetOpen(true);
      return;
    }
    if (mutation.isPending) return;
    mutation.mutate(
      { productId: product.id, quantity: q },
      {
        onSuccess: () => {
          toast.success(ADDED_TO_CART, { duration: TOAST_MS });
        },
        onError: (e) => {
          toast.error(addErrorText(e, product.name), { duration: TOAST_MS });
        },
      },
    );
  }

  const sheet = (
    <SignInToBuySheet
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      productName={product.name}
      onContinue={() => savePendingAdd({ productId: product.id, quantity })}
    />
  );

  return {
    hidden: ownSlug !== undefined && ownSlug === product.storeSlug,
    adding: mutation.isPending,
    add,
    sheet,
  };
}
