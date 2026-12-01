import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminStore } from '@/features/admin/moderation-types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const api = vi.hoisted(() => ({
  listAdminStores: vi.fn(),
  setStoreSuspension: vi.fn(),
  countOpenReports: vi.fn(async () => 0),
}));
vi.mock('@/features/admin/moderation-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/admin/moderation-api')>()),
  ...api,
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

import { StoresAdminPage } from '@/features/admin/StoresAdminPage';
import { renderRoutes } from '../../utils/renderRoutes';

const store = (over: Partial<AdminStore> = {}): AdminStore => ({
  id: 's1',
  name: 'Gelados Fresquinhos',
  slug: 'gelados',
  ownerName: 'Carla S.',
  productsCount: 4,
  orders30d: 9,
  status: 'approved',
  openReports: 2,
  ...over,
});

function mount() {
  return renderRoutes([{ path: '/admin/lojas', element: <StoresAdminPage /> }], '/admin/lojas');
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listAdminStores.mockResolvedValue([
    store(),
    store({ id: 's2', name: 'Mimos da Teresa', status: 'suspended', openReports: 0 }),
  ]);
  api.setStoreSuspension.mockResolvedValue('suspended');
});

describe('StoresAdminPage (A02, A02b)', () => {
  it('lista as lojas com o dono, os números e o estado', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 1, name: 'Lojas' })).toBeInTheDocument();
    const row = (await screen.findByText('Gelados Fresquinhos')).closest('tr')!;
    expect(within(row).getByText('Carla S.')).toBeInTheDocument();
    expect(within(row).getByText('Aprovada')).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: 'Suspender Gelados Fresquinhos' }),
    ).toBeInTheDocument();
    const other = screen.getByText('Mimos da Teresa').closest('tr')!;
    expect(within(other).getByText('Suspensa')).toBeInTheDocument();
    expect(
      within(other).getByRole('button', { name: 'Reativar Mimos da Teresa' }),
    ).toBeInTheDocument();
  });

  it('suspender pede o motivo e, em «Outro», a nota', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Suspender Gelados Fresquinhos' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Suspender Gelados Fresquinhos?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Suspender loja' }));
    expect(within(dialog).getByText(MESSAGES.suspensionReasonRequired)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Outro' }));
    await user.click(within(dialog).getByRole('button', { name: 'Suspender loja' }));
    expect(within(dialog).getByRole('textbox', { name: 'Nota para o dono' })).toHaveFocus();
    expect(api.setStoreSuspension).not.toHaveBeenCalled();
  });

  it('suspende com o estado esperado e relê', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Suspender Gelados Fresquinhos' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Denúncias confirmadas' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: /Nota para o dono/ }),
      'Fala connosco.',
    );
    const calls = api.listAdminStores.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Suspender loja' }));
    expect(api.setStoreSuspension).toHaveBeenCalledWith({
      storeId: 's1',
      suspended: true,
      reason: 'confirmed_reports',
      note: 'Fala connosco.',
      expectedStatus: 'approved',
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith('Gelados Fresquinhos foi suspensa.');
    expect(api.listAdminStores.mock.calls.length).toBeGreaterThan(calls);
  });

  it('reativar confirma e envia o estado esperado', async () => {
    api.setStoreSuspension.mockResolvedValue('approved');
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Reativar Mimos da Teresa' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reativar Mimos da Teresa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reativar loja' }));
    expect(api.setStoreSuspension).toHaveBeenCalledWith({
      storeId: 's2',
      suspended: false,
      note: '',
      expectedStatus: 'suspended',
    });
  });

  it('a loja mudou entretanto: aviso no diálogo e relê', async () => {
    api.setStoreSuspension.mockRejectedValue(
      new RpcError(MESSAGES.reportAlreadyDecided, 'ALREADY_DECIDED'),
    );
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Reativar Mimos da Teresa' }));
    const dialog = await screen.findByRole('alertdialog');
    const calls = api.listAdminStores.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Reativar loja' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      MESSAGES.reportAlreadyDecided,
    );
    await waitFor(() => expect(api.listAdminStores.mock.calls.length).toBeGreaterThan(calls));
  });

  it('pesquisa e filtra por estado', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Gelados Fresquinhos');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Estado' }), 'suspended');
    await waitFor(() =>
      expect(api.listAdminStores).toHaveBeenLastCalledWith({ q: '', status: 'suspended' }),
    );
  });
});
