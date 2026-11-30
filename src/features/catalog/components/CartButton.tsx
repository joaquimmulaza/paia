// Design system: Botão de ícone (s-iconbtn--ink) com o contador (p-count), o carrinho do
// cabeçalho. Liga a /carrinho; com sessão, mostra o número de linhas do carrinho.
import { ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useCart } from '@/features/cart/queries';
import { iconButtonClass } from './icon-button';

/** «Carrinho», ou «Carrinho, N produtos» para os leitores de ecrã (folha X03). */
export function cartLabel(count: number): string {
  if (count <= 0) return 'Carrinho';
  return count === 1 ? 'Carrinho, 1 produto' : `Carrinho, ${count} produtos`;
}

export function CartButton() {
  const { session } = useAuth();
  const cart = useCart({ enabled: !!session });
  const count = session ? (cart.data?.length ?? 0) : 0;
  return (
    <Link to="/carrinho" aria-label={cartLabel(count)} className={iconButtonClass('ink')}>
      <ShoppingCart aria-hidden="true" className="size-6" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-brand px-[5px] font-display text-[12px] leading-none font-bold text-ink"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
