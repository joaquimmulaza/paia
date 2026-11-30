import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoutes } from '../../utils/renderRoutes';
import { NOW, notification } from './fixtures';

const api = vi.hoisted(() => ({
  listMyNotifications: vi.fn(),
  countUnreadNotifications: vi.fn(),
  markNotificationsRead: vi.fn(),
}));
vi.mock('@/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/notifications/api')>()),
  ...api,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { NotificationsPage } from '@/features/notifications/NotificationsPage';

function mount() {
  return renderRoutes(
    [
      { path: '/notificacoes', element: <NotificationsPage /> },
      { path: '/pedidos/:codigo', element: <p>Pedido do comprador</p> },
      { path: '/vender/pedidos/:codigo', element: <p>Pedido da loja</p> },
      { path: '/', element: <p>Início</p> },
    ],
    '/notificacoes',
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  api.countUnreadNotifications.mockResolvedValue(2);
  api.markNotificationsRead.mockResolvedValue(1);
  api.listMyNotifications.mockResolvedValue({
    items: [
      notification({ id: 'n1' }),
      notification({
        id: 'n2',
        type: 'order_new',
        forSeller: true,
        orderCode: 'C4D8P2',
        createdAt: '2026-11-30T08:20:00Z',
      }),
      notification({
        id: 'n3',
        type: 'order_rejected',
        orderCode: 'Z9Y8X7',
        readAt: '2026-11-29T14:10:00Z',
        createdAt: '2026-11-29T13:05:00Z',
      }),
      notification({
        id: 'n4',
        type: 'order_completed',
        readAt: '2026-11-26T10:00:00Z',
        createdAt: '2026-11-26T09:00:00Z',
      }),
    ],
    next: null,
  });
});

afterEach(() => vi.useRealTimers());

describe('NotificationsPage (K04)', () => {
  it('agrupa por «Hoje», «Ontem» e datas, com as não lidas marcadas', async () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Notificações' })).toBeVisible();
    const today = await screen.findByRole('region', { name: 'Hoje' });
    const links = within(today).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Doces da Ana propôs outro local para o pedido #A3F2K9.');
    expect(links[0]).toHaveTextContent('09:40');
    expect(links[0]).toHaveTextContent('Não lida');
    expect(links[0]).toHaveTextContent('Responde para avançar.');
    expect(links[0]).toHaveAttribute('href', '/pedidos/A3F2K9');
    expect(links[1]).toHaveAttribute('href', '/vender/pedidos/C4D8P2');

    const yesterday = screen.getByRole('region', { name: 'Ontem' });
    const rejected = within(yesterday).getByRole('link');
    expect(rejected).toHaveTextContent('Doces da Ana rejeitou o pedido #Z9Y8X7.');
    expect(rejected).toHaveTextContent('14:05');
    expect(rejected).not.toHaveTextContent('Não lida');

    expect(screen.getByRole('region', { name: '26/11/26' })).toHaveTextContent(
      'O pedido #A3F2K9 foi concluído.',
    );
  });

  it('tocar numa não lida marca-a como lida e abre o destino', async () => {
    const user = userEvent.setup();
    const { router } = mount();
    const today = await screen.findByRole('region', { name: 'Hoje' });
    await user.click(within(today).getAllByRole('link')[0]!);
    expect(api.markNotificationsRead).toHaveBeenCalledWith(['n1']);
    await waitFor(() => expect(router.state.location.pathname).toBe('/pedidos/A3F2K9'));
  });

  it('tocar numa já lida não a volta a marcar', async () => {
    const user = userEvent.setup();
    const { router } = mount();
    const yesterday = await screen.findByRole('region', { name: 'Ontem' });
    await user.click(within(yesterday).getByRole('link'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/pedidos/Z9Y8X7'));
    expect(api.markNotificationsRead).not.toHaveBeenCalled();
  });

  it('«Marcar como lidas» marca todas', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Marcar como lidas' }));
    expect(api.markNotificationsRead).toHaveBeenCalledWith(null);
  });

  it('sem notificações diz que não há', async () => {
    api.listMyNotifications.mockResolvedValue({ items: [], next: null });
    api.countUnreadNotifications.mockResolvedValue(0);
    mount();
    expect(await screen.findByText('Não tens notificações.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Marcar como lidas' })).toBeNull();
  });
});
