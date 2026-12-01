import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { renderRoutes } from '../../../utils/renderRoutes';
import { acceptedOrder, NOW, pendingOrder } from './fixtures';

const api = vi.hoisted(() => ({
  getStoreOrder: vi.fn(),
  getOrderContacts: vi.fn(),
  acceptOrder: vi.fn(),
  rejectOrder: vi.fn(),
  cancelOrderAsSeller: vi.fn(),
  proposeLocation: vi.fn(),
  confirmLocation: vi.fn(),
  markReady: vi.fn(),
  markDelivered: vi.fn(),
}));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...api,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { StoreOrderPage } from '@/features/seller/orders/StoreOrderPage';

function mount(code = 'C4D8P2') {
  return renderRoutes(
    [
      { path: '/vender/pedidos/:codigo', element: <StoreOrderPage /> },
      { path: '/vender/pedidos', element: <p>Pedidos recebidos</p> },
    ],
    `/vender/pedidos/${code}`,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  api.getStoreOrder.mockResolvedValue(pendingOrder());
  api.getOrderContacts.mockResolvedValue({ firstName: 'Marta', phone: '923456789' });
  for (const fn of [
    api.acceptOrder,
    api.rejectOrder,
    api.cancelOrderAsSeller,
    api.proposeLocation,
    api.confirmLocation,
    api.markReady,
    api.markDelivered,
  ]) {
    fn.mockResolvedValue(undefined);
  }
});

afterEach(() => vi.useRealTimers());

describe('StoreOrderPage · pedido novo (V08)', () => {
  it('mostra o que a compradora pediu, sem telefone', async () => {
    mount();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pedido #C4D8P2' }),
    ).toBeInTheDocument();
    expect(api.getStoreOrder).toHaveBeenCalledWith('C4D8P2');
    expect(screen.getByRole('link', { name: 'Voltar aos pedidos' })).toHaveAttribute(
      'href',
      '/vender/pedidos',
    );
    expect(screen.getByText('A aguardar')).toBeVisible();
    const ticket = screen.getByRole('region', { name: 'Marta S. pediu' });
    expect(ticket).toHaveTextContent('2 × Fatia de bolo de chocolate');
    expect(ticket).toHaveTextContent('Total a receber');
    expect(ticket).toHaveTextContent('3 000 Kz');
    expect(ticket).toHaveTextContent('O stock já está reservado. Volta à loja se rejeitares.');
    const where = screen.getByRole('region', { name: 'Onde e quando Marta S. prefere' });
    expect(where).toHaveTextContent('Entrega na sala · B · 12');
    expect(where).toHaveTextContent('Hoje, 11:30 · «Estou na fila do meio, perto da janela.»');
    expect(api.getOrderContacts).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: /Ligar/ })).toBeNull();
  });

  it('«Sim, confirmo este local» aceita com a proposta vista', async () => {
    const user = userEvent.setup();
    mount();
    expect(await screen.findByRole('radio', { name: /Sim, confirmo este local/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Aceitar pedido' }));
    expect(api.acceptOrder).toHaveBeenCalledWith('o1', { confirm: true, expectedProposalId: 1 });
  });

  it('«Proponho outro» mostra os campos e aceita com a contraproposta', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('radio', { name: /Proponho outro/ }));
    const room = screen.getByLabelText('Sala');
    expect(room).toHaveValue('12');
    await user.clear(room);
    await user.type(room, '20');
    await user.type(screen.getByLabelText(/Mensagem/), 'Pode ser ao meio-dia?');
    await user.click(screen.getByRole('button', { name: 'Aceitar e propor local' }));
    expect(api.acceptOrder).toHaveBeenCalledWith('o1', {
      confirm: false,
      expectedProposalId: 1,
      proposal: {
        mode: 'classroom',
        building: 'B',
        room: '20',
        meetingPoint: null,
        preferredAt: null,
        message: 'Pode ser ao meio-dia?',
      },
    });
  });

  it('com «Combinar com o vendedor» só deixa propor', async () => {
    api.getStoreOrder.mockResolvedValue(
      pendingOrder({
        delivery: { ...pendingOrder().delivery, mode: 'arrange', building: null, room: null },
      }),
    );
    mount();
    expect(
      await screen.findByRole('radio', { name: /Proponho outra hora ou local/ }),
    ).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Sim, confirmo/ })).toBeNull();
  });

  it('com a hora já passada diz que passou e só deixa propor', async () => {
    api.getStoreOrder.mockResolvedValue(
      pendingOrder({
        delivery: { ...pendingOrder().delivery, preferredAt: '2026-11-29T15:00:00Z' },
      }),
    );
    mount();
    expect(await screen.findByText(MESSAGES.timePassed)).toBeVisible();
    expect(screen.queryByRole('radio', { name: /Sim, confirmo/ })).toBeNull();
    expect(screen.getByRole('radio', { name: /Proponho outra hora ou local/ })).toBeChecked();
  });

  it('«Rejeitar pedido» abre a V08b e rejeita com o motivo', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Rejeitar pedido' }));
    const dialog = screen.getByRole('dialog', { name: 'Rejeitar o pedido?' });
    expect(dialog).toHaveAccessibleDescription(
      'Marta S. recebe um aviso e o stock volta para a loja.',
    );
    await user.type(within(dialog).getByLabelText(/Porquê\?/), ' Hoje já não temos bolo. ');
    await user.click(within(dialog).getByRole('button', { name: 'Rejeitar pedido' }));
    expect(api.rejectOrder).toHaveBeenCalledWith('o1', 'Hoje já não temos bolo.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('«Voltar ao pedido» fecha a V08b sem rejeitar', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Rejeitar pedido' }));
    await user.click(screen.getByRole('button', { name: 'Voltar ao pedido' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.rejectOrder).not.toHaveBeenCalled();
  });

  it('um INVALID_TRANSITION relê o pedido e anuncia que mudou', async () => {
    const user = userEvent.setup();
    api.acceptOrder.mockRejectedValue(new RpcError(MESSAGES.orderChanged, 'INVALID_TRANSITION'));
    mount();
    await user.click(await screen.findByRole('button', { name: 'Aceitar pedido' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(MESSAGES.orderChanged),
    );
    await waitFor(() => expect(api.getStoreOrder).toHaveBeenCalledTimes(2));
  });

  it('depois de aceitar, o foco vai para o estado do pedido aceite', async () => {
    const user = userEvent.setup();
    api.getStoreOrder
      .mockResolvedValueOnce(pendingOrder())
      .mockResolvedValue(acceptedOrder({ code: 'C4D8P2' }));
    mount();
    await user.click(await screen.findByRole('button', { name: 'Aceitar pedido' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Aceite' })).toHaveFocus(),
    );
  });

  it('o pedido que mudou para cancelado anuncia na mesma região de estado', async () => {
    const user = userEvent.setup();
    api.acceptOrder.mockRejectedValue(new RpcError(MESSAGES.orderChanged, 'INVALID_TRANSITION'));
    api.getStoreOrder
      .mockResolvedValueOnce(pendingOrder())
      .mockResolvedValue(
        pendingOrder({ status: 'cancelled', cancelledBy: 'buyer', lastProposalId: 1 }),
      );
    mount();
    const button = await screen.findByRole('button', { name: 'Aceitar pedido' });
    const region = screen.getByRole('status');
    await user.click(button);
    await screen.findByRole('heading', { level: 2, name: 'Cancelado' });
    await waitFor(() => expect(region).toHaveTextContent(MESSAGES.orderChanged));
    expect(region).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Cancelado' })).toHaveFocus();
  });

  it('uma loja que deixou de estar aprovada mostra a mensagem do F2', async () => {
    const user = userEvent.setup();
    api.acceptOrder.mockRejectedValue(
      new RpcError(MESSAGES.storeNotAcceptingOrders, 'STORE_NOT_APPROVED'),
    );
    mount();
    await user.click(await screen.findByRole('button', { name: 'Aceitar pedido' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.storeNotApproved);
  });

  it('um pedido que não é da loja mostra «não encontrado»', async () => {
    api.getStoreOrder.mockResolvedValue(null);
    mount('ZZZZZZ');
    expect(await screen.findByText('Este pedido não existe ou não é da tua loja.')).toBeVisible();
  });
});

describe('StoreOrderPage · em curso (V09, V09b, V09c)', () => {
  it('aceite com o local combinado: estado, local, contacto e «Marcar como pronto»', async () => {
    const user = userEvent.setup();
    api.getStoreOrder.mockResolvedValue(acceptedOrder());
    mount('E2K9M4');
    expect(await screen.findByRole('heading', { level: 2, name: 'Aceite' })).toBeVisible();
    expect(screen.getByText('Pedido de Marta S.')).toBeVisible();
    expect(
      screen.getByText(
        'O local está combinado. Quando tiveres o produto contigo, marca como pronto.',
      ),
    ).toBeVisible();
    const steps = screen.getByRole('list', { name: 'Passos do pedido' });
    expect(within(steps).getAllByRole('listitem')[0]).toHaveTextContent('Recebido');
    const agreed = screen.getByRole('region', { name: 'Local combinado' });
    expect(agreed).toHaveTextContent('Entrega na sala · B · 12');
    expect(agreed).toHaveTextContent('Entrega na sala · B · 12 · Hoje, 12:00');
    // Como no V09: o que foi pedido e o total vão no cartão do local, sem «Resumo» à parte.
    expect(agreed).toHaveTextContent(
      '2 × Fatia de bolo de chocolate, 1 × Brigadeiros (6) · 4 200 Kz a receber',
    );
    expect(screen.queryByRole('region', { name: 'Resumo' })).toBeNull();
    const contact = await screen.findByRole('region', { name: 'Contacto do comprador' });
    expect(within(contact).getByRole('link')).toHaveAttribute('href', 'tel:923456789');

    await user.click(screen.getByRole('button', { name: 'Marcar como pronto' }));
    expect(api.markReady).toHaveBeenCalledWith('o1');
  });

  it('a compradora propôs outro local: «Confirmar local» e «Pronto» desativado', async () => {
    const user = userEvent.setup();
    const base = acceptedOrder();
    api.getStoreOrder.mockResolvedValue(
      acceptedOrder({
        agreementStatus: 'buyer_proposed',
        lastProposalId: 3,
        delivery: {
          ...base.delivery,
          room: '14',
          preferredAt: '2026-11-30T12:00:00Z',
          agreedAt: null,
        },
        proposals: [
          ...base.proposals,
          {
            id: 3,
            byRole: 'buyer',
            mode: 'classroom',
            building: 'B',
            room: '14',
            meetingPoint: null,
            timeAt: '2026-11-30T12:00:00Z',
            message: 'Ao meio-dia tenho exame. Pode ser às 13:00?',
            createdAt: '2026-11-30T09:00:00Z',
          },
        ],
      }),
    );
    mount('E2K9M4');
    const offer = await screen.findByRole('region', { name: 'Proposta de Marta S.' });
    expect(offer).toHaveTextContent('Entrega na sala · B · 14 · Hoje, 13:00');
    expect(offer).toHaveTextContent('«Ao meio-dia tenho exame. Pode ser às 13:00?»');
    const ready = screen.getByRole('button', { name: 'Marcar como pronto' });
    expect(ready).toBeDisabled();
    expect(ready).toHaveAccessibleDescription('Fica disponível quando o local estiver combinado.');

    await user.click(within(offer).getByRole('button', { name: 'Confirmar local' }));
    expect(api.confirmLocation).toHaveBeenCalledWith('o1', 3);
  });

  it('«Mudar o local» abre a folha só com sala e ponto de encontro e propõe', async () => {
    const user = userEvent.setup();
    api.getStoreOrder.mockResolvedValue(acceptedOrder());
    mount('E2K9M4');
    await user.click(await screen.findByRole('button', { name: 'Mudar o local' }));
    const dialog = screen.getByRole('dialog', { name: 'Mudar o local' });
    expect(
      within(dialog)
        .getAllByRole('radio')
        .map((r) => r.getAttribute('value')),
    ).toEqual(['classroom', 'meeting_point']);
    await user.clear(within(dialog).getByLabelText('Sala'));
    await user.type(within(dialog).getByLabelText('Sala'), '7');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar proposta' }));
    expect(api.proposeLocation).toHaveBeenCalledWith('o1', {
      mode: 'classroom',
      building: 'B',
      room: '7',
      meetingPoint: null,
      preferredAt: null,
      message: null,
    });
  });

  it('pronto: «Marcar como entregue»', async () => {
    const user = userEvent.setup();
    api.getStoreOrder.mockResolvedValue(acceptedOrder({ status: 'ready_for_handover' }));
    mount('E2K9M4');
    await user.click(await screen.findByRole('button', { name: 'Marcar como entregue' }));
    expect(api.markDelivered).toHaveBeenCalledWith('o1');
    expect(screen.queryByRole('button', { name: 'Mudar o local' })).toBeNull();
  });

  it('«Cancelar pedido» abre a V09b com o motivo obrigatório', async () => {
    const user = userEvent.setup();
    api.getStoreOrder.mockResolvedValue(acceptedOrder());
    mount('E2K9M4');
    await user.click(await screen.findByRole('button', { name: 'Cancelar pedido' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancelar o pedido?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(within(dialog).getByText(MESSAGES.reasonRequired)).toBeVisible();
    expect(within(dialog).getAllByRole('radio')[0]).toHaveFocus();
    expect(api.cancelOrderAsSeller).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('radio', { name: /Marta S\. não apareceu/ }));
    await user.type(within(dialog).getByLabelText(/Mais detalhes/), 'Esperei 15 minutos.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(api.cancelOrderAsSeller).toHaveBeenCalledWith(
      'o1',
      'buyer_no_show',
      'Esperei 15 minutos.',
    );
  });

  it('entregue: sem cancelar nem marcar, à espera da compradora', async () => {
    api.getStoreOrder.mockResolvedValue(acceptedOrder({ status: 'delivered' }));
    mount('E2K9M4');
    expect(await screen.findByRole('heading', { level: 2, name: 'Entregue' })).toBeVisible();
    expect(
      screen.getByText(
        'Marcaste o pedido como entregue. Marta S. confirma a receção, ou o pedido fica concluído sozinho ao fim de 2 dias.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Marcar como/ })).toBeNull();
  });

  it('cancelado pelo vendedor mostra o motivo', async () => {
    api.getStoreOrder.mockResolvedValue(
      acceptedOrder({
        status: 'cancelled',
        cancelledBy: 'seller',
        cancelReasonCode: 'buyer_gave_up',
        cancelReasonText: null,
        cancelledAt: '2026-11-30T09:30:00Z',
      }),
    );
    mount('E2K9M4');
    expect(await screen.findByRole('heading', { level: 2, name: 'Cancelado' })).toBeVisible();
    expect(screen.getByText('Cancelaste o pedido na entrega.')).toBeVisible();
    expect(screen.getByText('Marta S. desistiu.')).toBeVisible();
    expect(api.getOrderContacts).not.toHaveBeenCalled();
  });
});

describe('StoreOrderPage · denunciar o comprador e avaliação recebida (V09d)', () => {
  const future = new Date(NOW.getTime() + 20 * 86_400_000).toISOString();
  const past = new Date(NOW.getTime() - 60_000).toISOString();
  const done = {
    status: 'completed' as const,
    readyAt: '2026-11-30T09:00:00Z',
    deliveredAt: '2026-11-30T09:10:00Z',
    completedAt: '2026-11-30T09:20:00Z',
    completedBy: 'buyer' as const,
  };

  it('aceite: «Denunciar o comprador» abre a folha com os motivos do vendedor', async () => {
    api.getStoreOrder.mockResolvedValue(acceptedOrder());
    const user = userEvent.setup();
    mount('E2K9M4');
    await user.click(await screen.findByRole('button', { name: 'Denunciar o comprador' }));
    const dialog = await screen.findByRole('dialog', { name: 'Denunciar o comprador' });
    expect(
      within(dialog)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['Não apareceu na entrega', 'Comportamento ofensivo', 'Outro']);
  });

  it('pedido novo (ainda não aceite) não tem «Denunciar o comprador»', async () => {
    mount();
    expect(await screen.findByRole('button', { name: 'Aceitar pedido' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Denunciar o comprador' })).toBeNull();
  });

  it('concluído com avaliação: mostra-a e mantém «Denunciar o comprador» no prazo', async () => {
    api.getStoreOrder.mockResolvedValue(
      acceptedOrder({
        ...done,
        reportDeadline: future,
        review: { rating: 4, comment: 'Bolo bom.', createdAt: '2026-11-30T09:40:00Z' },
      }),
    );
    mount('E2K9M4');
    const card = (await screen.findByRole('heading', { name: 'Avaliação recebida' })).closest(
      'section',
    )!;
    expect(within(card).getByText('4 de 5 · Bom')).toBeInTheDocument();
    expect(within(card).getByText('Bolo bom.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Denunciar o comprador' })).toBeInTheDocument();
  });

  it('concluído há mais de 30 dias: sem «Denunciar o comprador»', async () => {
    api.getStoreOrder.mockResolvedValue(acceptedOrder({ ...done, reportDeadline: past }));
    mount('E2K9M4');
    await screen.findByRole('heading', { level: 2, name: 'Concluído' });
    expect(screen.queryByRole('button', { name: 'Denunciar o comprador' })).toBeNull();
  });

  it('cancelado antes de aceitar: sem «Denunciar o comprador»', async () => {
    api.getStoreOrder.mockResolvedValue(
      pendingOrder({
        status: 'cancelled',
        cancelledAt: '2026-11-30T09:30:00Z',
        cancelledBy: 'buyer',
        reportDeadline: future,
      }),
    );
    mount();
    await screen.findByRole('heading', { level: 2, name: 'Cancelado' });
    expect(screen.queryByRole('button', { name: 'Denunciar o comprador' })).toBeNull();
  });
});
