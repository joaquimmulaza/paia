import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { CheckoutError } from '@/features/cart/api';
import { CartButton } from '@/features/catalog/components/CartButton';
import { ProductCard } from '@/features/catalog/components/ProductCard';
import type { CatalogProduct } from '@/features/catalog/types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { renderRoutes } from '../../utils/renderRoutes';
import { line } from './fixtures';

const api = vi.hoisted(() => ({
  getMyCart: vi.fn(),
  addToCart: vi.fn(),
  setCartQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  createCheckout: vi.fn(),
}));
vi.mock('@/features/cart/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/cart/api')>()),
  ...api,
}));
const seller = vi.hoisted(() => ({ getMyStore: vi.fn() }));
vi.mock('@/features/seller/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/seller/api')>()),
  ...seller,
}));
const auth = vi.hoisted(() => ({
  state: { session: null as null | { user: { id: string } }, loading: false },
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => auth.state }));

import { CartPage } from '@/features/cart/CartPage';

const PRODUCT: CatalogProduct = {
  id: 'p-bolo',
  name: 'Fatia de bolo de chocolate',
  priceKz: 1500,
  stock: 10,
  createdAt: '2020-01-01T00:00:00.000000+00:00',
  storeName: 'Doces da Ana',
  storeSlug: 'doces-da-ana',
  categorySlug: 'doces',
  mainImagePath: null,
};

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        {ui}
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const addButton = () =>
  screen.getByRole('button', { name: 'Adicionar Fatia de bolo de chocolate ao carrinho' });

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  auth.state = { session: null, loading: false };
  api.getMyCart.mockResolvedValue([]);
  api.addToCart.mockResolvedValue(1);
  seller.getMyStore.mockResolvedValue(null);
});

describe('visitante (C06)', () => {
  it('«Adicionar» abre a folha «Entra para fazer o pedido», com o nome do produto', async () => {
    const user = userEvent.setup();
    wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    const sheet = screen.getByRole('dialog', { name: 'Entra para fazer o pedido' });
    expect(sheet).toHaveAccessibleDescription(
      'Podes ver tudo sem conta. Para comprar, precisas de entrar, para o vendedor saber quem fez o pedido. Depois de entrares, Fatia de bolo de chocolate vai para o carrinho.',
    );
    expect(within(sheet).getByRole('link', { name: 'Entrar' })).toHaveAttribute(
      'href',
      '/entrar?voltar=%2Fcarrinho',
    );
    expect(within(sheet).getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
      'href',
      '/criar-conta?voltar=%2Fcarrinho',
    );
    expect(api.addToCart).not.toHaveBeenCalled();
    expect(seller.getMyStore).not.toHaveBeenCalled();
  });

  it('«Continuar a ver» fecha a folha e não guarda o produto', async () => {
    const user = userEvent.setup();
    wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    await user.click(screen.getByRole('button', { name: 'Continuar a ver' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addButton()).toHaveFocus();
    expect(sessionStorage.length).toBe(0);
  });

  it('depois de entrar, o C07 junta o produto ao carrinho uma só vez', async () => {
    const user = userEvent.setup();
    const { unmount } = wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    await user.click(screen.getByRole('link', { name: 'Entrar' }));
    unmount();

    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.getMyCart.mockResolvedValue([line({ quantity: 1 })]);
    renderRoutes(
      [
        {
          path: '/carrinho',
          element: (
            <>
              <CartPage />
              <Toaster />
            </>
          ),
        },
      ],
      '/carrinho',
    );
    await waitFor(() => expect(api.addToCart).toHaveBeenCalledWith('p-bolo', 1));
    expect(await screen.findByText('Adicionado ao carrinho.')).toBeInTheDocument();
    expect(api.addToCart).toHaveBeenCalledTimes(1);
    expect(sessionStorage.length).toBe(0);
  });

  it('se o produto guardado esgotou entretanto, o C07 avisa sem juntar nada', async () => {
    sessionStorage.setItem(
      'paia:pending-cart',
      JSON.stringify({ productId: 'p-bolo', quantity: 1, at: Date.now() }),
    );
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.addToCart.mockRejectedValue(new CheckoutError(new RpcError('x', 'OUT_OF_STOCK', 'p-bolo')));
    renderRoutes(
      [
        {
          path: '/carrinho',
          element: (
            <>
              <CartPage />
              <Toaster />
            </>
          ),
        },
      ],
      '/carrinho',
    );
    expect(await screen.findByText(MESSAGES.outOfStock())).toBeInTheDocument();
    expect(api.addToCart).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('paia:pending-cart')).toBeNull();
  });

  it('o carrinho do visitante é uma ligação para /carrinho, sem contador', () => {
    wrap(<CartButton />);
    expect(screen.getByRole('link', { name: 'Carrinho' })).toHaveAttribute('href', '/carrinho');
    expect(api.getMyCart).not.toHaveBeenCalled();
  });
});

describe('com sessão', () => {
  beforeEach(() => {
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
  });

  it('«Adicionar» junta 1 ao carrinho e avisa «Adicionado ao carrinho.»', async () => {
    const user = userEvent.setup();
    wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    expect(api.addToCart).toHaveBeenCalledWith('p-bolo', 1);
    expect(await screen.findByText('Adicionado ao carrinho.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('esgotado entretanto: o aviso nomeia o produto', async () => {
    const user = userEvent.setup();
    api.addToCart.mockRejectedValue(new CheckoutError(new RpcError('x', 'OUT_OF_STOCK', 'p-bolo')));
    wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    expect(
      await screen.findByText(MESSAGES.outOfStock('Fatia de bolo de chocolate')),
    ).toBeInTheDocument();
  });

  it('outro erro mostra o texto traduzido', async () => {
    const user = userEvent.setup();
    api.addToCart.mockRejectedValue(new RpcError(MESSAGES.cartFull, 'CART_FULL'));
    wrap(<ProductCard product={PRODUCT} />);
    await user.click(addButton());
    expect(await screen.findByText(MESSAGES.cartFull)).toBeInTheDocument();
  });

  it('um produto da própria loja não tem «Adicionar»', async () => {
    seller.getMyStore.mockResolvedValue({ id: 's-ana', slug: 'doces-da-ana', status: 'approved' });
    wrap(<ProductCard product={PRODUCT} />);
    await waitFor(() => expect(seller.getMyStore).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Fatia de bolo de chocolate/ }),
      ).not.toBeInTheDocument(),
    );
  });

  it('o carrinho mostra o número de linhas: «Carrinho, 3 produtos»', async () => {
    api.getMyCart.mockResolvedValue([line(), line({ productId: 'b' }), line({ productId: 'c' })]);
    wrap(<CartButton />);
    const link = await screen.findByRole('link', { name: 'Carrinho, 3 produtos' });
    expect(link).toHaveAttribute('href', '/carrinho');
    expect(within(link).getByText('3')).toBeInTheDocument();
  });

  it('uma só linha: «Carrinho, 1 produto»', async () => {
    api.getMyCart.mockResolvedValue([line()]);
    wrap(<CartButton />);
    expect(await screen.findByRole('link', { name: 'Carrinho, 1 produto' })).toBeInTheDocument();
  });
});
