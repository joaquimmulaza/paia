import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoutes } from '../../utils/renderRoutes';

const auth = vi.hoisted(() => ({ session: { user: { id: 'u1' } } as unknown }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: auth.session, loading: false }),
}));
const api = vi.hoisted(() => ({ countUnreadNotifications: vi.fn() }));
vi.mock('@/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/notifications/api')>()),
  ...api,
}));
const rt = vi.hoisted(() => {
  const handlers: Array<() => void> = [];
  const channel = vi.fn(() => {
    const ch = {
      on: vi.fn((_t: string, _f: unknown, h: () => void) => {
        handlers.push(h);
        return ch;
      }),
      subscribe: vi.fn(() => ch),
    };
    return ch;
  });
  return { handlers, channel, removeChannel: vi.fn() };
});
vi.mock('@/lib/supabase', () => ({
  supabase: { channel: rt.channel, removeChannel: rt.removeChannel },
}));

import {
  NotificationsButton,
  notificationsLabel,
} from '@/features/catalog/components/NotificationsButton';
import { useNotificationsRealtime } from '@/features/notifications/realtime';

function Header() {
  useNotificationsRealtime('u1');
  return <NotificationsButton />;
}

beforeEach(() => {
  vi.clearAllMocks();
  rt.handlers.length = 0;
  auth.session = { user: { id: 'u1' } };
});

describe('NotificationsButton (sino, X04)', () => {
  it('liga a /notificacoes com o número por ler', async () => {
    api.countUnreadNotifications.mockResolvedValue(2);
    renderRoutes([{ path: '/', element: <NotificationsButton /> }], '/');
    const bell = await screen.findByRole('link', { name: 'Notificações, 2 por ler' });
    expect(bell).toHaveAttribute('href', '/notificacoes');
    expect(bell).toHaveTextContent('2');
  });

  it('a 0 não mostra número', async () => {
    api.countUnreadNotifications.mockResolvedValue(0);
    renderRoutes([{ path: '/', element: <NotificationsButton /> }], '/');
    await waitFor(() => expect(api.countUnreadNotifications).toHaveBeenCalled());
    const bell = screen.getByRole('link', { name: 'Notificações' });
    expect(bell).toHaveTextContent('');
  });

  it('sem sessão não pede o número e leva a entrar', () => {
    auth.session = null;
    renderRoutes([{ path: '/', element: <NotificationsButton /> }], '/');
    expect(screen.getByRole('link', { name: 'Notificações' })).toHaveAttribute(
      'href',
      '/notificacoes',
    );
    expect(api.countUnreadNotifications).not.toHaveBeenCalled();
  });

  it('uma notificação pelo Realtime atualiza o número sem recarregar', async () => {
    api.countUnreadNotifications.mockResolvedValueOnce(1).mockResolvedValue(2);
    renderRoutes([{ path: '/', element: <Header /> }], '/');
    await screen.findByRole('link', { name: 'Notificações, 1 por ler' });
    act(() => rt.handlers[0]!());
    expect(await screen.findByRole('link', { name: 'Notificações, 2 por ler' })).toBeVisible();
  });

  it('notificationsLabel', () => {
    expect(notificationsLabel(0)).toBe('Notificações');
    expect(notificationsLabel(1)).toBe('Notificações, 1 por ler');
    expect(notificationsLabel(120)).toBe('Notificações, 120 por ler');
  });
});
