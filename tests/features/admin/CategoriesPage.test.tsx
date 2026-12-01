import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminCategory } from '@/features/admin/categories-types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const api = vi.hoisted(() => ({
  listAdminCategories: vi.fn(),
  saveCategory: vi.fn(),
  setCategoryVisible: vi.fn(),
  reorderCategories: vi.fn(),
}));
vi.mock('@/features/admin/categories-api', () => api);
vi.mock('@/features/admin/moderation-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/admin/moderation-api')>()),
  countOpenReports: vi.fn(async () => 0),
}));
vi.mock('@/features/admin/applications-api', () => ({
  countPendingApplications: vi.fn(async () => 0),
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'admin-1' } }, loading: false }),
}));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast,
}));

import { CategoriesPage } from '@/features/admin/CategoriesPage';
import { renderRoutes } from '../../utils/renderRoutes';

const cat = (id: string, name: string, over: Partial<AdminCategory> = {}): AdminCategory => ({
  id,
  name,
  slug: id,
  position: 0,
  isVisible: true,
  productsCount: 3,
  storesCount: 1,
  ...over,
});

const LIST = [
  cat('doces', 'Doces', { productsCount: 38, storesCount: 6 }),
  cat('salgados', 'Salgados', { position: 1 }),
  cat('outros', 'Outros', { position: 2, isVisible: false }),
];

function mount() {
  return renderRoutes(
    [{ path: '/admin/categorias', element: <CategoriesPage /> }],
    '/admin/categorias',
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listAdminCategories.mockResolvedValue(LIST);
  api.saveCategory.mockResolvedValue('nova');
  api.setCategoryVisible.mockResolvedValue(undefined);
  api.reorderCategories.mockResolvedValue(undefined);
});

describe('CategoriesPage (A05r)', () => {
  it('lista com produtos, lojas e o interruptor de visibilidade', async () => {
    mount();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Categorias' }),
    ).toBeInTheDocument();
    const row = (await screen.findByText('Doces')).closest('tr')!;
    expect(within(row).getByText('38')).toBeInTheDocument();
    expect(within(row).getByText('6')).toBeInTheDocument();
    expect(within(row).getByRole('switch', { name: 'Doces visível' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Outros visível' })).not.toBeChecked();
    expect(screen.getByText('Escondida')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Subir Doces' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Descer Outros' })).toBeNull();
  });

  it('adicionar sem nome dá erro e foco no campo', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Doces');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText(MESSAGES.categoryNameRequired)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nova categoria' })).toHaveFocus();
    expect(api.saveCategory).not.toHaveBeenCalled();
  });

  it('adicionar com nome chama a API, avisa e relê', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Doces');
    const calls = api.listAdminCategories.mock.calls.length;
    await user.type(screen.getByRole('textbox', { name: 'Nova categoria' }), 'Livros');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(api.saveCategory).toHaveBeenCalledWith({ id: null, name: 'Livros' });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Categoria adicionada.'));
    expect(screen.getByRole('textbox', { name: 'Nova categoria' })).toHaveValue('');
    await waitFor(() => expect(api.listAdminCategories.mock.calls.length).toBeGreaterThan(calls));
  });

  it('nome repetido: o erro fica junto ao campo', async () => {
    api.saveCategory.mockRejectedValue(new RpcError(MESSAGES.categoryNameTaken, 'NAME_TAKEN'));
    const user = userEvent.setup();
    mount();
    await screen.findByText('Doces');
    await user.type(screen.getByRole('textbox', { name: 'Nova categoria' }), 'doces');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText(MESSAGES.categoryNameTaken)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nova categoria' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('mudar o nome abre o diálogo com o nome atual e guarda', async () => {
    const user = userEvent.setup();
    mount();
    const row = (await screen.findByText('Doces')).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Mudar nome' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mudar o nome de Doces' });
    const field = within(dialog).getByRole('textbox', { name: 'Nome' });
    expect(field).toHaveValue('Doces');
    expect(within(dialog).getByText(/O endereço da categoria não muda\./)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, 'Doces e bolos');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(api.saveCategory).toHaveBeenCalledWith({ id: 'doces', name: 'Doces e bolos' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith('Guardámos o nome.');
  });

  it('esconder chama a API com o estado novo', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('switch', { name: 'Doces visível' }));
    expect(api.setCategoryVisible).toHaveBeenCalledWith('doces', false);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Doces está escondida.'));
  });

  it('descer troca a ordem e o foco fica na mesma categoria', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Descer Doces' }));
    expect(api.reorderCategories).toHaveBeenCalledWith(['salgados', 'doces', 'outros']);
    api.listAdminCategories.mockResolvedValue([
      { ...LIST[1], position: 0 },
      { ...LIST[0], position: 1 },
      LIST[2],
    ]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Descer Doces' })).toHaveFocus());
    expect(toast.success).toHaveBeenCalledWith('Guardámos a ordem.');
  });

  it('ao chegar ao fundo, o foco passa para «Subir» da mesma categoria', async () => {
    const user = userEvent.setup();
    let resolveReorder: () => void = () => {};
    api.reorderCategories.mockImplementation(() => new Promise<void>((r) => (resolveReorder = r)));
    mount();
    await user.click(await screen.findByRole('button', { name: 'Descer Salgados' }));
    api.listAdminCategories.mockResolvedValue([
      LIST[0],
      { ...LIST[2], position: 1 },
      { ...LIST[1], position: 2 },
    ]);
    resolveReorder();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Subir Salgados' })).toHaveFocus(),
    );
    expect(screen.queryByRole('button', { name: 'Descer Salgados' })).toBeNull();
  });
});
