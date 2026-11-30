import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sellerApi = vi.hoisted(() => ({ getMyStore: vi.fn() }));
vi.mock('@/features/seller/api', () => sellerApi);
const ordersApi = vi.hoisted(() => ({ countStoreOrders: vi.fn(), listStoreOrders: vi.fn() }));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...ordersApi,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'user-test' } }, loading: false }),
  currentUserId: () => 'user-test',
}));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast,
}));

import { StoreDashboardPage } from '@/features/seller/StoreDashboardPage';
import { renderRoutes } from '../../utils/renderRoutes';
import { makeStore } from './fixtures';
import { NOW, page, storeSummary } from './orders/fixtures';

function mount() {
  return renderRoutes(
    [
      { path: '/vender', element: <p>Quero vender</p> },
      { path: '/vender/estado', element: <p>Estado</p> },
      { path: '/vender/pedido', element: <p>Pedido</p> },
      { path: '/vender/loja', element: <StoreDashboardPage /> },
    ],
    '/vender/loja',
  );
}

const approved = makeStore({ status: 'approved', kind: 'approved', logoPath: 'stores/x.webp' });

beforeEach(() => {
  vi.clearAllMocks();
  ordersApi.countStoreOrders.mockResolvedValue({ newCount: 0, activeCount: 0, staleNewCount: 0 });
  ordersApi.listStoreOrders.mockResolvedValue(page([]));
});

describe('StoreDashboardPage (V04b)', () => {
  it('com 0 produtos publicados mostra «Publica o primeiro produto»', async () => {
    sellerApi.getMyStore.mockResolvedValue(approved);
    mount();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Publica o primeiro produto' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Doces da Ana' })).toBeVisible();
    expect(screen.getByText('Aprovada')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Publicar produto' })).toHaveAttribute(
      'href',
      '/vender/produtos/novo',
    );
    expect(document.title).toBe('Doces da Ana · PAIÁ');
  });

  it('mostra os números de get_my_store, com ligação ao filtro', async () => {
    sellerApi.getMyStore.mockResolvedValue(
      makeStore({
        ...approved,
        publishedProductsCount: 12,
        soldOutProductsCount: 1,
        hiddenProductsCount: 2,
      }),
    );
    mount();
    const published = await screen.findByRole('link', { name: '12 Publicados' });
    expect(published).toHaveAttribute('href', '/vender/produtos?filtro=publicados');
    expect(screen.getByRole('link', { name: '1 Esgotados' })).toHaveAttribute(
      'href',
      '/vender/produtos?filtro=esgotados',
    );
    expect(screen.getByRole('link', { name: '2 Ocultos' })).toHaveAttribute(
      'href',
      '/vender/produtos?filtro=ocultos',
    );
    expect(screen.queryByText('Publica o primeiro produto')).not.toBeInTheDocument();
    // V04: com produtos, «Publicar produto» fica por baixo dos contadores.
    expect(screen.getByRole('link', { name: 'Publicar produto' })).toHaveAttribute(
      'href',
      '/vender/produtos/novo',
    );
  });

  it('tem a navegação da loja, com «Pedidos recebidos»', async () => {
    sellerApi.getMyStore.mockResolvedValue(approved);
    mount();
    const nav = await screen.findByRole('navigation', { name: 'Gerir loja' });
    expect(nav).toBeVisible();
    expect(screen.getByRole('link', { name: 'Produtos' })).toHaveAttribute(
      'href',
      '/vender/produtos',
    );
    expect(screen.getByRole('link', { name: 'Editar loja' })).toHaveAttribute(
      'href',
      '/vender/loja/editar',
    );
    expect(screen.getByRole('link', { name: 'Ver a loja como comprador' })).toHaveAttribute(
      'href',
      '/loja/doces-da-ana',
    );
    expect(within(nav).getByRole('link', { name: 'Pedidos recebidos' })).toHaveAttribute(
      'href',
      '/vender/pedidos',
    );
    expect(screen.queryByText('Disponível em breve')).not.toBeInTheDocument();
  });

  it('mostra os contadores dos pedidos (V04c)', async () => {
    sellerApi.getMyStore.mockResolvedValue(approved);
    ordersApi.countStoreOrders.mockResolvedValue({ newCount: 3, activeCount: 2, staleNewCount: 1 });
    mount();
    expect(await screen.findByRole('link', { name: '3 Pedidos novos' })).toHaveAttribute(
      'href',
      '/vender/pedidos',
    );
    expect(screen.getByRole('link', { name: '2 Em curso' })).toHaveAttribute(
      'href',
      '/vender/pedidos?ver=em-curso',
    );
    const nav = screen.getByRole('navigation', { name: 'Gerir loja' });
    expect(within(nav).getByRole('link', { name: /Pedidos recebidos/ })).toHaveTextContent('3');
    expect(within(nav).getByLabelText('3 novos')).toBeInTheDocument();
  });

  it('«Precisa de ti» lista os pedidos novos e destaca os que esperam há mais de 2 horas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    try {
      sellerApi.getMyStore.mockResolvedValue(approved);
      ordersApi.countStoreOrders.mockResolvedValue({
        newCount: 2,
        activeCount: 0,
        staleNewCount: 1,
      });
      ordersApi.listStoreOrders.mockResolvedValue(
        page([
          storeSummary({
            id: 'o1',
            code: 'H8RT2W',
            totalKz: 2400,
            mode: 'meeting_point',
            createdAt: '2026-11-30T07:00:00Z',
          }),
          storeSummary({ id: 'o2', code: 'C4D8P2', createdAt: '2026-11-30T09:55:00Z' }),
        ]),
      );
      mount();
      const section = await screen.findByRole('region', { name: 'Precisa de ti' });
      expect(ordersApi.listStoreOrders).toHaveBeenCalledWith('new', undefined);
      const [stale, fresh] = within(section).getAllByRole('link') as [HTMLElement, HTMLElement];
      expect(stale).toHaveAttribute('href', '/vender/pedidos/H8RT2W');
      expect(stale).toHaveTextContent('#H8RT2W · Novo pedido · 2 400 Kz');
      expect(stale).toHaveTextContent('Há 3 horas à espera. Ponto de encontro');
      expect(stale).toHaveTextContent('Responder');
      expect(stale.className).toMatch(/bg-warning-tint/);
      expect(fresh).toHaveTextContent('Entrega na sala · há 5 min');
      expect(fresh.className).not.toMatch(/bg-warning-tint/);
      expect(
        within(section).getByText(
          'Os pedidos não expiram. O comprador pode cancelar enquanto esperas.',
        ),
      ).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sem pedidos novos não mostra «Precisa de ti»', async () => {
    sellerApi.getMyStore.mockResolvedValue(approved);
    mount();
    await screen.findByRole('navigation', { name: 'Gerir loja' });
    await waitFor(() => expect(ordersApi.countStoreOrders).toHaveBeenCalled());
    expect(ordersApi.listStoreOrders).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Precisa de ti' })).not.toBeInTheDocument();
  });

  it.each([
    ['suspended', '/vender/estado'],
    ['pending', '/vender/estado'],
    ['draft', '/vender/pedido'],
  ] as const)('uma loja %s segue para %s', async (kind, path) => {
    sellerApi.getMyStore.mockResolvedValue(makeStore({ kind }));
    const { router } = mount();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(path));
  });

  it('sem loja segue para /vender', async () => {
    sellerApi.getMyStore.mockResolvedValue(null);
    const { router } = mount();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/vender'));
  });
});
