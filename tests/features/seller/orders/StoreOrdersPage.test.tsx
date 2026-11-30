import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoutes } from '../../../utils/renderRoutes';
import { NOW, page, storeSummary } from './fixtures';

const api = vi.hoisted(() => ({
  listStoreOrders: vi.fn(),
  countStoreOrders: vi.fn(),
}));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...api,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { StoreOrdersPage } from '@/features/seller/orders/StoreOrdersPage';

function mount(path = '/vender/pedidos') {
  return renderRoutes(
    [
      { path: '/vender/pedidos', element: <StoreOrdersPage /> },
      { path: '/vender/pedidos/:codigo', element: <p>Pedido</p> },
      { path: '/vender/loja', element: <p>Painel</p> },
    ],
    path,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  api.countStoreOrders.mockResolvedValue({ newCount: 2, activeCount: 3, staleNewCount: 0 });
  api.listStoreOrders.mockImplementation(async (filter: string) => {
    if (filter === 'new') {
      return page([
        storeSummary({ id: 'o1', code: 'C4D8P2', createdAt: '2026-11-30T09:55:00Z' }),
        storeSummary({
          id: 'o2',
          code: 'D1F0Q7',
          totalKz: 1200,
          firstItemName: 'Brigadeiros (6)',
          firstItemQuantity: 1,
          mode: 'meeting_point',
          createdAt: '2026-11-30T09:48:00Z',
        }),
      ]);
    }
    if (filter === 'active') {
      return page([
        storeSummary({
          id: 'o3',
          code: 'E2K9M4',
          status: 'accepted',
          agreementStatus: 'agreed',
          totalKz: 8000,
          preferredAt: '2026-11-30T11:00:00Z',
        }),
        storeSummary({
          id: 'o4',
          code: 'A3F2K9',
          status: 'accepted',
          agreementStatus: 'seller_counter',
          itemCount: 3,
          totalKz: 4200,
        }),
      ]);
    }
    return page([storeSummary({ id: 'o5', code: 'Z9Y8X7', status: 'completed' })]);
  });
});

afterEach(() => vi.useRealTimers());

describe('StoreOrdersPage (V07)', () => {
  it('mostra os separadores com os números e os pedidos novos', async () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Pedidos recebidos' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voltar ao painel' })).toHaveAttribute(
      'href',
      '/vender/loja',
    );
    expect(await screen.findByRole('button', { name: 'Novos · 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Em curso · 3' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Terminados' })).toBeVisible();
    expect(api.listStoreOrders).toHaveBeenCalledWith('new', undefined);

    const list = await screen.findByRole('list', { name: 'Pedidos novos' });
    const links = within(list).getAllByRole('link');
    // Do mais antigo para o mais recente, pela ordem que a base devolve.
    expect(links[0]).toHaveAttribute('href', '/vender/pedidos/C4D8P2');
    expect(links[0]).toHaveTextContent('#C4D8P2 · 2 × Fatia de bolo de chocolate');
    expect(links[0]).toHaveTextContent('3 000 Kz · Entrega na sala · há 5 min');
    expect(links[0]).toHaveTextContent('A aguardar');
    expect(links[1]).toHaveTextContent('1 200 Kz · Ponto de encontro · há 12 min');
    expect(
      screen.getByText(
        'Vês os dados de entrega dos pedidos desta loja. O telefone do comprador só aparece depois de aceitares.',
      ),
    ).toBeVisible();
  });

  it('em curso mostra o local combinado ou a espera pelo comprador', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = mount();
    await user.click(await screen.findByRole('button', { name: 'Em curso · 3' }));
    expect(router.state.location.search).toBe('?ver=em-curso');
    const list = await screen.findByRole('list', { name: 'Pedidos em curso' });
    const [agreed, counter] = within(list).getAllByRole('link');
    expect(agreed).toHaveTextContent('8 000 Kz · Local combinado · Hoje, 12:00');
    expect(agreed).toHaveTextContent('Aceite');
    expect(counter).toHaveTextContent('#A3F2K9 · 3 produtos');
    expect(counter).toHaveTextContent('4 200 Kz · À espera do comprador (novo local)');
  });

  it('terminados lê o filtro done', async () => {
    mount('/vender/pedidos?ver=terminados');
    const list = await screen.findByRole('list', { name: 'Pedidos terminados' });
    expect(within(list).getByRole('link')).toHaveTextContent('Concluído');
    expect(api.listStoreOrders).toHaveBeenCalledWith('done', undefined);
  });

  it('sem pedidos novos diz que não há', async () => {
    api.listStoreOrders.mockResolvedValue(page([]));
    api.countStoreOrders.mockResolvedValue({ newCount: 0, activeCount: 0, staleNewCount: 0 });
    mount();
    expect(await screen.findByText('Não tens pedidos novos.')).toBeVisible();
  });
});
