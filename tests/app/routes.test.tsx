import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyProfile } from '@/features/auth/api';

const auth = vi.hoisted(() => ({
  state: { session: null as unknown, loading: false },
  useAuth: vi.fn(),
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: auth.useAuth,
  currentUserId: () => null,
}));

const api = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getMyProfile: vi.fn(),
  hasSession: vi.fn(async () => false),
  startRecoverySession: vi.fn(),
}));
vi.mock('@/features/auth/api', () => api);

const catalog = vi.hoisted(() => ({
  listCategories: vi.fn(async () => []),
  searchProducts: vi.fn(async () => ({ items: [], next: null })),
  getProduct: vi.fn(),
  listStores: vi.fn(async () => []),
  getStore: vi.fn(),
  listFeaturedStores: vi.fn(async () => []),
}));
vi.mock('@/features/catalog/api', () => catalog);

const admin = vi.hoisted(() => ({
  FEATURES_CHANGED: 'A lista mudou. Atualizámos a ordem; tenta outra vez.',
  listFeatures: vi.fn(async () => []),
  saveFeature: vi.fn(),
  setFeatureActive: vi.fn(),
  removeFeature: vi.fn(),
  reorderFeatures: vi.fn(),
}));
vi.mock('@/features/admin/api', () => admin);

const applications = vi.hoisted(() => ({
  listApplications: vi.fn(async () => []),
  getApplication: vi.fn(async () => null),
  listStoreDecisions: vi.fn(async () => []),
  countPendingApplications: vi.fn(async () => 0),
  decideStore: vi.fn(),
}));
vi.mock('@/features/admin/applications-api', () => applications);

const seller = vi.hoisted(() => ({
  getMyStore: vi.fn(async () => null),
  getMyStoreDecisions: vi.fn(async () => []),
}));
vi.mock('@/features/seller/api', () => seller);

const orders = vi.hoisted(() => ({
  listMyOrders: vi.fn(async () => ({ items: [], next: null })),
  // Este ficheiro tem o seu próprio mock da api, que substitui o do setup.
  countMyOrdersNeedingAction: vi.fn(async () => 0),
}));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...orders,
}));

const reviews = vi.hoisted(() => ({
  listStoreReviews: vi.fn(async () => ({ items: [], next: null })),
  createReview: vi.fn(),
}));
vi.mock('@/features/reviews/api', () => reviews);

import { routes } from '@/app/router';
import { renderRoutes } from '../utils/renderRoutes';

const student: MyProfile = {
  fullName: 'Teste Estudante',
  phone: '923456789',
  affiliation: 'student',
  course: 'Engenharia',
  curricularYear: '1.º ano',
  shift: 'Manhã',
  classGroup: 'A',
  isAdmin: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.state = { session: null, loading: false };
  auth.useAuth.mockImplementation(() => auth.state);
});

describe('rotas da aplicação', () => {
  it('/pedidos/:codigo/avaliar (K05) pede sessão e guarda o regresso', async () => {
    const { router } = renderRoutes(routes, '/pedidos/A3F2K9/avaliar');
    await screen.findByRole('heading', { level: 1 });
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe(
      `?${new URLSearchParams({ voltar: '/pedidos/A3F2K9/avaliar' })}`,
    );
  });

  it('/loja/:slug/avaliacoes é pública e mostra a lista completa (C04c)', async () => {
    renderRoutes(routes, '/loja/doces-da-ana/avaliacoes');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Avaliações' }),
    ).toBeInTheDocument();
  });

  it('no perfil (com RequireAuth), terminar sessão acaba em /entrar', async () => {
    const user = userEvent.setup({ delay: null });
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.getMyProfile.mockResolvedValue(student);
    api.signOut.mockImplementation(async () => {
      auth.state = { session: null, loading: false };
    });
    const { router } = renderRoutes(routes, '/perfil');

    await user.click(await screen.findByRole('button', { name: 'Terminar sessão' }));
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
  });

  it.each(['/entrar', '/criar-conta'])('%s não tem a navegação inferior', async (path) => {
    renderRoutes(routes, path);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('navigation', { name: 'Navegação principal' })).toBeNull();
  });

  it.each(['/', '/explorar', '/lojas'])('%s tem a navegação inferior', async (path) => {
    renderRoutes(routes, path);
    expect(
      await screen.findByRole('navigation', { name: 'Navegação principal' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['/', 'O que procuras hoje?'],
    ['/explorar', 'Explorar'],
    ['/lojas', 'Lojas'],
  ])('%s mostra o título «%s»', async (path, title) => {
    renderRoutes(routes, path);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it.each([
    ['/', 'PAIÁ', 'Início'],
    ['/explorar', 'Explorar · PAIÁ', 'Explorar'],
    ['/lojas', 'Lojas · PAIÁ', 'Lojas'],
  ])('%s tem o título «%s» e o separador %s ativo', async (path, title, tab) => {
    renderRoutes(routes, path);
    expect(await screen.findByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe(title);
  });

  it('/confirmar é aberta: sem sessão nem fragmento mostra «Esta ligação já não serve»', async () => {
    const { router } = renderRoutes(routes, '/confirmar');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Esta ligação já não serve' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/confirmar');
  });

  it('/pedidos sem sessão vai para /entrar com voltar', async () => {
    const { router } = renderRoutes(routes, '/pedidos');
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Fpedidos');
  });

  it('/pedidos com sessão abre «Os meus pedidos», com o separador Pedidos ativo', async () => {
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    renderRoutes(routes, '/pedidos');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Os meus pedidos' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe('Pedidos · PAIÁ');
  });

  it('/pedidos/:codigo sem sessão vai para /entrar com voltar', async () => {
    const { router } = renderRoutes(routes, '/pedidos/A3F2K9');
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Fpedidos%2FA3F2K9');
  });

  it('/admin redireciona para /admin/candidaturas (com sessão de administrador)', async () => {
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.getMyProfile.mockResolvedValue({ ...student, isAdmin: true });
    const { router } = renderRoutes(routes, '/admin');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Candidaturas de lojas' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/candidaturas');
  });

  it('/admin/destaques continua a abrir os destaques', async () => {
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.getMyProfile.mockResolvedValue({ ...student, isAdmin: true });
    renderRoutes(routes, '/admin/destaques');
    expect(await screen.findByRole('heading', { level: 1, name: 'Destaques' })).toBeInTheDocument();
  });

  it('/admin/candidaturas sem sessão vai para /entrar com voltar', async () => {
    const { router } = renderRoutes(routes, '/admin/candidaturas');
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Fadmin%2Fcandidaturas');
  });

  it('/admin/destaques sem sessão vai para /entrar com voltar', async () => {
    const { router } = renderRoutes(routes, '/admin/destaques');
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Fadmin%2Fdestaques');
  });

  it.each([
    '/vender',
    '/vender/pedido',
    '/vender/estado',
    '/vender/pedido/ver',
    '/vender/loja',
    '/vender/loja/editar',
    '/vender/produtos',
    '/vender/produtos/novo',
    '/vender/produtos/p1',
  ])('%s sem sessão vai para /entrar com voltar', async (path) => {
    const { router } = renderRoutes(routes, path);
    expect(await screen.findByRole('heading', { name: 'Entra no PAIÁ' })).toBeInTheDocument();
    expect(new URLSearchParams(router.state.location.search).get('voltar')).toBe(path);
  });

  it('/vender com sessão de estudante sem loja mostra o V01', async () => {
    auth.state = { session: { user: { id: 'u1' } }, loading: false };
    api.getMyProfile.mockResolvedValue(student);
    renderRoutes(routes, '/vender');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Vende à tua comunidade',
    );
  });

  it('uma rota desconhecida mostra «Página não encontrada» com ligação ao início', async () => {
    renderRoutes(routes, '/nao-existe/mesmo');
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent('Página não encontrada');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('Página não encontrada · PAIÁ');
  });
});
