import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { formatKz } from '@/lib/format';
import { renderRoutes } from '../../utils/renderRoutes';
import { BLOCO, line, twoStoreCart } from './fixtures';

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
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { CartPage } from '@/features/cart/CartPage';

function renderCart() {
  return renderRoutes(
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
      { path: '/checkout/entrega', element: <p>Página Entrega</p> },
      { path: '/explorar', element: <p>Página Explorar</p> },
    ],
    '/carrinho',
  );
}

const store = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  api.getMyCart.mockResolvedValue(twoStoreCart());
  api.setCartQuantity.mockResolvedValue(undefined);
  api.removeFromCart.mockResolvedValue(undefined);
});

describe('CartPage (C07)', () => {
  it('o título é «Carrinho» e avisa que há um pedido por loja', async () => {
    renderCart();
    expect(screen.getByRole('heading', { level: 1, name: 'Carrinho' })).toBeInTheDocument();
    expect(
      await screen.findByText(
        /Vamos criar 2 pedidos, um para cada loja\. Cada vendedor aceita o seu\./,
      ),
    ).toBeInTheDocument();
  });

  it('agrupa por loja com «Pedido N de M», o subtotal e o total', async () => {
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    expect(within(ana).getByText('Pedido 1 de 2')).toBeInTheDocument();
    expect(within(ana).getByText('Fatia de bolo de chocolate')).toBeInTheDocument();
    expect(within(ana).getByText('Brigadeiros (6)')).toBeInTheDocument();
    expect(within(ana).getByTestId('store-subtotal').textContent).toContain(formatKz(4200));
    expect(
      within(ana).getByText(
        (_, el) => el?.tagName === 'P' && el.textContent === `${formatKz(1500)} cada`,
      ),
    ).toBeInTheDocument();
    const bloco = store('Salgados do Bloco');
    expect(within(bloco).getByText('Pedido 2 de 2')).toBeInTheDocument();
    expect(within(bloco).getByTestId('store-subtotal').textContent).toContain(formatKz(500));
    expect(screen.getByText('Total · 2 pedidos')).toBeInTheDocument();
    expect(screen.getByTestId('cart-total').textContent).toContain(formatKz(4700));
  });

  it('com uma só loja não há aviso de vários pedidos e o total diz «1 pedido»', async () => {
    api.getMyCart.mockResolvedValue([line()]);
    renderCart();
    expect(await screen.findByText('Total · 1 pedido')).toBeInTheDocument();
    expect(screen.queryByText(/um para cada loja/)).not.toBeInTheDocument();
    expect(screen.getByText('Pedido 1 de 1')).toBeInTheDocument();
  });

  it('«Aumentar» fica desativado no stock, com «Só há 1 disponível.»', async () => {
    renderCart();
    const bloco = await screen.findByRole('region', { name: 'Salgados do Bloco' });
    const qty = within(bloco).getByRole('group', { name: 'Quantidade de Pastéis de carne (3)' });
    expect(within(qty).getByRole('button', { name: 'Aumentar' })).toBeDisabled();
    expect(within(bloco).getByText('Só há 1 disponível.')).toBeInTheDocument();
  });

  it('«Aumentar» e «Diminuir» mudam a quantidade; «Diminuir» fica desativado em 1', async () => {
    const user = userEvent.setup();
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    const bolo = within(ana).getByRole('group', {
      name: 'Quantidade de Fatia de bolo de chocolate',
    });
    await user.click(within(bolo).getByRole('button', { name: 'Aumentar' }));
    expect(api.setCartQuantity).toHaveBeenCalledWith('p-bolo', 3);
    await user.click(within(bolo).getByRole('button', { name: 'Diminuir' }));
    expect(api.setCartQuantity).toHaveBeenCalledWith('p-bolo', 1);
    const brig = within(ana).getByRole('group', { name: 'Quantidade de Brigadeiros (6)' });
    expect(within(brig).getByRole('button', { name: 'Diminuir' })).toBeDisabled();
  });

  it('«Remover» tira a linha', async () => {
    const user = userEvent.setup();
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    await user.click(within(ana).getByRole('button', { name: 'Remover Brigadeiros (6)' }));
    expect(api.removeFromCart).toHaveBeenCalledWith('p-brig');
  });

  it('uma falha ao mudar a quantidade é anunciada e o carrinho volta a ser lido', async () => {
    const user = userEvent.setup();
    const { RpcError } = await import('@/lib/rpc');
    api.setCartQuantity.mockRejectedValue(
      new RpcError('Escolhe entre 1 e 99.', 'INVALID_QUANTITY'),
    );
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    const calls = api.getMyCart.mock.calls.length;
    await user.click(
      within(
        within(ana).getByRole('group', { name: 'Quantidade de Fatia de bolo de chocolate' }),
      ).getByRole('button', { name: 'Aumentar' }),
    );
    expect(await screen.findByText('Escolhe entre 1 e 99.')).toBeInTheDocument();
    await waitFor(() => expect(api.getMyCart.mock.calls.length).toBeGreaterThan(calls));
  });

  it('«Continuar para a entrega» leva ao C08', async () => {
    const user = userEvent.setup();
    renderCart();
    await user.click(await screen.findByRole('button', { name: 'Continuar para a entrega' }));
    expect(await screen.findByText('Página Entrega')).toBeInTheDocument();
  });

  it('carrinho vazio apaga um request_id guardado (nunca repete um envio antigo)', async () => {
    sessionStorage.setItem(
      'paia:checkout-request',
      JSON.stringify({ key: 'x', id: '00000000-0000-4000-8000-000000000009', at: Date.now() }),
    );
    api.getMyCart.mockResolvedValue([]);
    renderCart();
    await screen.findByRole('heading', { name: 'O carrinho está vazio.' });
    expect(sessionStorage.getItem('paia:checkout-request')).toBeNull();
  });

  it('carrinho vazio: «O carrinho está vazio.» com uma ligação para explorar', async () => {
    api.getMyCart.mockResolvedValue([]);
    renderCart();
    expect(
      await screen.findByRole('heading', { name: 'O carrinho está vazio.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar produtos' })).toHaveAttribute(
      'href',
      '/explorar',
    );
    expect(
      screen.queryByRole('button', { name: 'Continuar para a entrega' }),
    ).not.toBeInTheDocument();
  });
});

describe('CartPage (C07b), produtos que mudaram', () => {
  beforeEach(() => {
    api.getMyCart.mockResolvedValue([
      line(),
      line({
        productId: 'p-brig',
        productName: 'Brigadeiros (6)',
        quantity: 1,
        unitPriceKz: null,
        stock: null,
        available: false,
      }),
      line({
        productId: 'p-past',
        productName: 'Pastéis de carne (3)',
        ...BLOCO,
        quantity: 3,
        unitPriceKz: 1500,
        stock: 1,
      }),
    ]);
  });

  it('avisa quantos mudaram e desativa «Continuar» com o motivo', async () => {
    renderCart();
    expect(
      await screen.findByText(
        '2 produtos mudaram desde que os juntaste. Corrige-os para continuar.',
      ),
    ).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Continuar para a entrega' });
    expect(next).toBeDisabled();
    expect(next).toHaveAccessibleDescription('Corrige os produtos assinalados para continuar.');
  });

  it('a linha indisponível não tem preço: «Indisponível», «Já não está à venda.» e «Remover»', async () => {
    const user = userEvent.setup();
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    expect(within(ana).getByText('Indisponível')).toBeInTheDocument();
    expect(within(ana).getByText('Já não está à venda.')).toBeInTheDocument();
    expect(
      within(ana).queryByRole('group', { name: 'Quantidade de Brigadeiros (6)' }),
    ).not.toBeInTheDocument();
    // O subtotal só conta o que está à venda.
    expect(within(ana).getByTestId('store-subtotal').textContent).toContain(formatKz(3000));
    await user.click(within(ana).getByRole('button', { name: 'Remover Brigadeiros (6)' }));
    expect(api.removeFromCart).toHaveBeenCalledWith('p-brig');
  });

  it('acima do stock: «Só há 1 disponível. Tinhas 3.» e «Ficar com 1»', async () => {
    const user = userEvent.setup();
    renderCart();
    const bloco = await screen.findByRole('region', { name: 'Salgados do Bloco' });
    expect(within(bloco).getByText('Só há 1 disponível. Tinhas 3.')).toBeInTheDocument();
    await user.click(within(bloco).getByRole('button', { name: 'Ficar com 1' }));
    expect(api.setCartQuantity).toHaveBeenCalledWith('p-past', 1);
  });

  it('à venda mas com stock 0: «Esgotado», «Esgotou entretanto.» e só «Remover»', async () => {
    const user = userEvent.setup();
    api.getMyCart.mockResolvedValue([line({ stock: 0 })]);
    renderCart();
    const ana = await screen.findByRole('region', { name: 'Doces da Ana' });
    expect(within(ana).getByText('Esgotado')).toBeInTheDocument();
    expect(within(ana).getByText('Esgotou entretanto.')).toBeInTheDocument();
    expect(within(ana).queryByRole('group', { name: /Quantidade/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar para a entrega' })).toBeDisabled();
    await user.click(
      within(ana).getByRole('button', { name: 'Remover Fatia de bolo de chocolate' }),
    );
    expect(api.removeFromCart).toHaveBeenCalledWith('p-bolo');
  });

  it('um só produto mudado usa o singular', async () => {
    api.getMyCart.mockResolvedValue([line({ available: false, unitPriceKz: null, stock: null })]);
    renderCart();
    expect(
      await screen.findByText('1 produto mudou desde que o juntaste. Corrige-o para continuar.'),
    ).toBeInTheDocument();
  });
});
