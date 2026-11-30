import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomNav } from '@/components/paia/BottomNav';
import { renderRoutes } from '../utils/renderRoutes';

const auth = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: auth.session, loading: false }),
}));
const api = vi.hoisted(() => ({ countMyOrdersNeedingAction: vi.fn() }));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...api,
}));

function mount(active: 'inicio' | 'explorar' | 'lojas' | 'pedidos' | 'perfil') {
  return renderRoutes([{ path: '/', element: <BottomNav active={active} /> }], '/');
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.session = null;
  api.countMyOrdersNeedingAction.mockResolvedValue(0);
});

describe('BottomNav', () => {
  it('tem os 5 separadores de C01, na ordem, com destinos', () => {
    mount('inicio');
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Início',
      'Explorar',
      'Lojas',
      'Pedidos',
      'Perfil',
    ]);
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/',
      '/explorar',
      '/lojas',
      '/pedidos',
      '/perfil',
    ]);
  });

  it('marca só o separador ativo com aria-current="page"', () => {
    mount('pedidos');
    const current = screen
      .getAllByRole('link')
      .filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Pedidos');
  });

  it('sem sessão, não pede o contador de «Pedidos»', () => {
    mount('inicio');
    expect(api.countMyOrdersNeedingAction).not.toHaveBeenCalled();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('com sessão, mostra quantos pedidos precisam de ti', async () => {
    auth.session = { user: { id: 'u1' } };
    api.countMyOrdersNeedingAction.mockResolvedValue(2);
    mount('inicio');
    const tab = screen.getByRole('link', { name: /Pedidos/ });
    const count = await within(tab).findByRole('img', { name: '2 pedidos precisam de ti' });
    expect(count).toHaveTextContent('2');
  });

  it('no singular, «1 pedido precisa de ti»', async () => {
    auth.session = { user: { id: 'u1' } };
    api.countMyOrdersNeedingAction.mockResolvedValue(1);
    mount('inicio');
    expect(await screen.findByRole('img', { name: '1 pedido precisa de ti' })).toBeInTheDocument();
  });

  it('a 0 não mostra o contador', async () => {
    auth.session = { user: { id: 'u1' } };
    mount('inicio');
    await vi.waitFor(() => expect(api.countMyOrdersNeedingAction).toHaveBeenCalled());
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
