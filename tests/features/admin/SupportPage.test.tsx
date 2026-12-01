import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportOrder, SupportOrderSummary } from '@/features/admin/support-types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { detail } from '../orders/fixtures';

const api = vi.hoisted(() => ({
  searchOrders: vi.fn(),
  getSupportOrder: vi.fn(),
  cancelOrder: vi.fn(),
  searchUsers: vi.fn(),
  listUserOrders: vi.fn(),
  getUserContacts: vi.fn(),
  listUserAccess: vi.fn(),
  getSupportUser: vi.fn(),
}));
vi.mock('@/features/admin/support-api', () => api);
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

import { SupportPage } from '@/features/admin/SupportPage';
import { renderRoutes } from '../../utils/renderRoutes';

const summary: SupportOrderSummary = {
  id: 'o1',
  code: '6PL0Q2',
  buyerName: 'Carla T.',
  storeName: 'Gelados Fresquinhos',
  totalKz: 1600,
  status: 'pending_seller',
  createdAt: '2026-11-27T12:50:00Z',
};

function order(over: Partial<SupportOrder> = {}): SupportOrder {
  return {
    ...detail({
      id: 'o1',
      code: '6PL0Q2',
      status: 'pending_seller',
      buyerDisplayName: 'Carla T.',
      events: [{ type: 'created', actorRole: 'buyer', createdAt: '2026-11-27T12:50:00Z' }],
    }),
    buyerId: 'u-buyer',
    ownerId: 'u-owner',
    canCancel: true,
    ...over,
  };
}

function mount(entry = '/admin/suporte') {
  return renderRoutes([{ path: '/admin/suporte', element: <SupportPage /> }], entry);
}

async function openOrder(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('searchbox', { name: 'Código do pedido' }), '6pl0');
  await user.click(await screen.findByRole('button', { name: '#6PL0Q2' }));
  return screen.findByRole('region', { name: 'Pedido #6PL0Q2' });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.searchOrders.mockResolvedValue([summary]);
  api.getSupportOrder.mockResolvedValue(order());
  api.cancelOrder.mockResolvedValue(undefined);
});

describe('SupportPage · Pedidos (A06, A06b)', () => {
  it('antes de pesquisar: o separador «Pedidos» e a indicação', async () => {
    mount();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Utilizadores e pedidos' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pedidos' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText('Escreve o código do pedido para veres o estado e o histórico.'),
    ).toBeInTheDocument();
    expect(api.searchOrders).not.toHaveBeenCalled();
  });

  it('pesquisa pelo código e mostra o detalhe com o histórico e as ligações às pessoas', async () => {
    const user = userEvent.setup();
    const { router } = mount();
    const box = await openOrder(user);
    expect(api.searchOrders).toHaveBeenLastCalledWith('6pl0');
    expect(within(box).getByText(/O comprador enviou o pedido\./)).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: 'Cancelar pedido' })).toBeInTheDocument();
    await user.click(within(box).getByRole('link', { name: 'Carla T.' }));
    expect(router.state.location.search).toBe('?ver=utilizadores&pessoa=u-buyer');
  });

  it('sem resultados: o vazio', async () => {
    api.searchOrders.mockResolvedValue([]);
    const user = userEvent.setup();
    mount();
    await user.type(screen.getByRole('searchbox', { name: 'Código do pedido' }), 'zzzz99');
    expect(
      await screen.findByText('Não encontrámos nenhum pedido com esse código.'),
    ).toBeInTheDocument();
  });

  it('sem «Cancelar pedido» quando a equipa não pode cancelar', async () => {
    api.getSupportOrder.mockResolvedValue(order({ status: 'delivered', canCancel: false }));
    const user = userEvent.setup();
    mount();
    const box = await openOrder(user);
    expect(within(box).queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
  });

  it('cancelar sem motivo: erro e foco no campo', async () => {
    const user = userEvent.setup();
    mount();
    const box = await openOrder(user);
    await user.click(within(box).getByRole('button', { name: 'Cancelar pedido' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Cancelar o pedido #6PL0Q2?' });
    expect(
      within(dialog).getByText(
        'O comprador e o vendedor são avisados e veem este motivo. O stock volta.',
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(within(dialog).getByText(MESSAGES.supportCancelReasonRequired)).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Motivo' })).toHaveFocus();
    expect(api.cancelOrder).not.toHaveBeenCalled();
  });

  it('cancelar com motivo envia o estado esperado, avisa e relê', async () => {
    const user = userEvent.setup();
    mount();
    const box = await openOrder(user);
    await user.click(within(box).getByRole('button', { name: 'Cancelar pedido' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Motivo' }),
      'Vendedor sem resposta',
    );
    const calls = api.getSupportOrder.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(api.cancelOrder).toHaveBeenCalledWith({
      orderId: 'o1',
      reason: 'Vendedor sem resposta',
      expectedStatus: 'pending_seller',
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith('Cancelámos o pedido #6PL0Q2.');
    await waitFor(() => expect(api.getSupportOrder.mock.calls.length).toBeGreaterThan(calls));
  });

  it('o pedido mudou entretanto: aviso no diálogo e relê', async () => {
    api.cancelOrder.mockRejectedValue(
      new RpcError(MESSAGES.supportOrderChanged, 'ALREADY_DECIDED'),
    );
    const user = userEvent.setup();
    mount();
    const box = await openOrder(user);
    await user.click(within(box).getByRole('button', { name: 'Cancelar pedido' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Motivo' }),
      'Vendedor sem resposta',
    );
    const calls = api.getSupportOrder.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      MESSAGES.supportOrderChanged,
    );
    await waitFor(() => expect(api.getSupportOrder.mock.calls.length).toBeGreaterThan(calls));
  });
});

const bruno = {
  id: 'u-owner',
  shortName: 'Bruno M.',
  affiliation: 'student' as const,
  storeName: 'Gelados Fresquinhos',
  storeStatus: 'approved' as const,
  ordersCount: 2,
  createdAt: '2026-10-01T10:00:00Z',
};
const me = { ...bruno, id: 'admin-1', shortName: 'Ana P.', storeName: null, storeStatus: null };
const contacts = {
  fullName: '[Nome completo]',
  email: '[email]',
  phone: '[telefone]',
  affiliation: 'student' as const,
  academic: { course: '[Curso]', curricularYear: '[Ano]', shift: '[Turno]', classGroup: '[Turma]' },
};

describe('SupportPage · Utilizadores (A06c)', () => {
  beforeEach(() => {
    api.searchUsers.mockResolvedValue([bruno, me]);
    api.getSupportUser.mockResolvedValue(bruno);
    api.listUserOrders.mockResolvedValue([
      {
        code: '6PL0Q2',
        role: 'sold',
        status: 'pending_seller',
        totalKz: 1600,
        createdAt: '2026-11-27T12:50:00Z',
      },
      {
        code: 'B7K1Q2',
        role: 'bought',
        status: 'completed',
        totalKz: 900,
        createdAt: '2026-11-16T12:50:00Z',
      },
    ]);
    api.listUserAccess.mockResolvedValue([]);
    api.getUserContacts.mockResolvedValue(contacts);
  });

  async function openBruno(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('searchbox', { name: 'Pesquisar pelo nome' }), 'bru');
    await user.click(await screen.findByRole('button', { name: 'Bruno M.' }));
    return screen.findByRole('region', { name: 'Bruno M.' });
  }

  it('menos de 2 letras não pesquisa', async () => {
    const user = userEvent.setup();
    mount('/admin/suporte?ver=utilizadores');
    await user.type(await screen.findByRole('searchbox', { name: 'Pesquisar pelo nome' }), 'b');
    expect(screen.getByText('Escreve pelo menos 2 letras.')).toBeInTheDocument();
    expect(api.searchUsers).not.toHaveBeenCalled();
  });

  it('a lista e o detalhe sem contactos, com os pedidos e os acessos', async () => {
    const user = userEvent.setup();
    mount('/admin/suporte?ver=utilizadores');
    const list = await screen.findByRole('region', { name: 'Utilizadores' });
    await user.type(screen.getByRole('searchbox', { name: 'Pesquisar pelo nome' }), 'bru');
    const row = (await within(list).findByRole('button', { name: 'Bruno M.' })).closest('tr')!;
    expect(within(row).getByText('Estudante')).toBeInTheDocument();
    expect(within(row).getByText(/Gelados Fresquinhos/)).toBeInTheDocument();
    const box = await openBruno(user);
    expect(within(box).getByText('Vendeu')).toBeInTheDocument();
    expect(within(box).getByText('Comprou')).toBeInTheDocument();
    expect(within(box).getByText('Ninguém viu os contactos desta pessoa.')).toBeInTheDocument();
    expect(screen.queryByText('[telefone]')).toBeNull();
    expect(api.getUserContacts).not.toHaveBeenCalled();
  });

  it('ver contactos pede o motivo, regista uma vez e mostra', async () => {
    const user = userEvent.setup();
    mount('/admin/suporte?ver=utilizadores');
    const box = await openBruno(user);
    await user.click(within(box).getByRole('button', { name: 'Ver contactos' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Ver os contactos de Bruno M.?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Ver contactos' }));
    expect(within(dialog).getByText(MESSAGES.supportReasonRequired)).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Motivo' })).toHaveFocus();
    expect(api.getUserContacts).not.toHaveBeenCalled();
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Motivo' }),
      'Pedido preso há dias',
    );
    const accessCalls = api.listUserAccess.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Ver contactos' }));
    expect(api.getUserContacts).toHaveBeenCalledTimes(1);
    expect(api.getUserContacts).toHaveBeenCalledWith('u-owner', 'Pedido preso há dias');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(within(box).getByText('[telefone]')).toBeInTheDocument();
    expect(within(box).getByText('[Curso] · [Ano] · [Turno] · [Turma]')).toBeInTheDocument();
    await waitFor(() => expect(api.listUserAccess.mock.calls.length).toBeGreaterThan(accessCalls));

    await user.click(within(box).getByRole('button', { name: 'Esconder contactos' }));
    expect(within(box).queryByText('[telefone]')).toBeNull();
    await user.click(within(box).getByRole('button', { name: 'Ver contactos' }));
    const again = await screen.findByRole('alertdialog');
    expect(within(again).getByRole('textbox', { name: 'Motivo' })).toHaveValue('');
    expect(api.getUserContacts).toHaveBeenCalledTimes(1);
  });

  it('a própria conta não tem «Ver contactos»', async () => {
    api.getSupportUser.mockResolvedValue(me);
    mount('/admin/suporte?ver=utilizadores&pessoa=admin-1');
    const box = await screen.findByRole('region', { name: 'Ana P.' });
    expect(within(box).queryByRole('button', { name: 'Ver contactos' })).toBeNull();
  });

  it('abre a pessoa a partir do endereço (ligação de um pedido)', async () => {
    mount('/admin/suporte?ver=utilizadores&pessoa=u-owner');
    expect(await screen.findByRole('region', { name: 'Bruno M.' })).toBeInTheDocument();
    expect(api.getSupportUser).toHaveBeenCalledWith('u-owner');
  });
});
