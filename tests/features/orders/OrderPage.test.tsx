import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RpcError } from '@/lib/rpc';
import { MESSAGES } from '@/lib/errors';
import { renderRoutes } from '../../utils/renderRoutes';
import { agreedDelivery, detail, NOW } from './fixtures';

const api = vi.hoisted(() => ({
  getMyOrder: vi.fn(),
  getOrderContacts: vi.fn(),
  agreeLocation: vi.fn(),
  proposeLocation: vi.fn(),
  cancelOrderAsBuyer: vi.fn(),
  confirmReceived: vi.fn(),
}));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...api,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));
const soon = vi.hoisted(() => ({ comingSoon: vi.fn() }));
vi.mock('@/components/paia/ComingSoon', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/paia/ComingSoon')>()),
  ...soon,
}));

import { OrderPage } from '@/features/orders/OrderPage';

function renderOrder(code = 'A3F2K9') {
  return renderRoutes(
    [
      { path: '/pedidos/:codigo', element: <OrderPage /> },
      { path: '/pedidos', element: <p>Lista de pedidos</p> },
    ],
    `/pedidos/${code}`,
  );
}

function completed(overrides: Parameters<typeof detail>[0] = {}) {
  const future = new Date(NOW.getTime() + 20 * 86_400_000).toISOString();
  return detail({
    status: 'completed',
    agreementStatus: 'agreed',
    delivery: agreedDelivery,
    readyAt: '2026-11-30T09:00:00Z',
    deliveredAt: '2026-11-30T09:10:00Z',
    completedAt: '2026-11-30T09:20:00Z',
    completedBy: 'buyer',
    reviewDeadline: future,
    reportDeadline: future,
    ...overrides,
  });
}

const statusHeading = () =>
  screen.findByRole('heading', {
    level: 2,
    name: /^(Aceite|A aguardar|Pronto|Entregue|Concluído|Rejeitado|Cancelado)$/,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  api.getMyOrder.mockResolvedValue(detail());
  api.getOrderContacts.mockResolvedValue({ firstName: 'Ana', phone: '923456789' });
  api.agreeLocation.mockResolvedValue(undefined);
  api.proposeLocation.mockResolvedValue(undefined);
  api.cancelOrderAsBuyer.mockResolvedValue(undefined);
  api.confirmReceived.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('OrderPage · aceite com contraproposta (C11)', () => {
  it('mostra o código, o estado, os passos e a proposta do vendedor', async () => {
    renderOrder();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pedido #A3F2K9' }),
    ).toBeInTheDocument();
    expect(api.getMyOrder).toHaveBeenCalledWith('A3F2K9');
    expect(screen.getByRole('link', { name: 'Voltar aos pedidos' })).toHaveAttribute(
      'href',
      '/pedidos',
    );
    expect(await statusHeading()).toHaveTextContent('Aceite');
    expect(
      screen.getByText(
        'O vendedor aceitou o teu pedido, mas propôs outro local. Responde para ele poder preparar a entrega.',
      ),
    ).toBeInTheDocument();

    const steps = screen.getByRole('list', { name: 'Passos do pedido' });
    const items = within(steps).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual([
      'Enviado',
      'Aceite',
      'Pronto',
      'Entregue',
      'Concluído',
    ]);
    expect(items[1]).toHaveAttribute('aria-current', 'step');

    const offer = screen.getByRole('region', { name: 'Proposta do vendedor' });
    expect(
      within(offer).getByText('Ponto de encontro · Cantina · Hoje, 12:00'),
    ).toBeInTheDocument();
    expect(
      within(offer).getByText('Tinhas pedido: Entrega na sala · B · 12 · Hoje, 10:30'),
    ).toBeInTheDocument();
    expect(
      within(offer).getByText('«Às 10:30 estou em aula. Pode ser ao meio-dia?»'),
    ).toBeInTheDocument();
  });

  it('o resumo tem as linhas, o total e o pagamento', async () => {
    renderOrder();
    const summary = await screen.findByRole('region', { name: 'Resumo' });
    expect(within(summary).getByText('2 × Fatia de bolo de chocolate')).toBeInTheDocument();
    expect(within(summary).getByText('3 000 Kz')).toBeInTheDocument();
    expect(within(summary).getByText('4 200 Kz')).toBeInTheDocument();
    expect(
      within(summary).getByText('Pagamento combinado diretamente com o vendedor.'),
    ).toBeInTheDocument();
  });

  it('o histórico vem dos eventos, do mais recente para o mais antigo', async () => {
    renderOrder();
    const history = await screen.findByRole('region', { name: 'Histórico' });
    expect(
      within(history)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Hoje, 09:40 · O vendedor propôs outro local.',
      'Hoje, 09:38 · O vendedor aceitou o pedido.',
      'Hoje, 09:12 · Enviaste o pedido.',
    ]);
  });

  it('«Aceitar» chama agreeLocation com a proposta vista e leva o foco ao estado', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(api.agreeLocation).toHaveBeenCalledWith('o1', 2);
    await waitFor(() => expect(api.getMyOrder).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Aceite' })).toHaveFocus(),
    );
  });

  it('um INVALID_TRANSITION relê o pedido e anuncia que mudou', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.orderChanged, 'INVALID_TRANSITION'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Este pedido mudou. Atualizámos o estado.',
      ),
    );
    await waitFor(() => expect(api.getMyOrder).toHaveBeenCalledTimes(2));
  });

  it('um STALE_PROPOSAL também relê e anuncia', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.orderChanged, 'STALE_PROPOSAL'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(MESSAGES.orderChanged),
    );
  });

  it('um INVALID_TIME ao aceitar diz que a hora já passou', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.invalidTime, 'INVALID_TIME'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A hora pedida já passou.');
  });

  it('outro erro aparece num alerta com o texto traduzido', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.generic);
  });
});

describe('OrderPage · propor outro local (C11b)', () => {
  it('abre a folha com a proposta do vendedor e só as duas modalidades', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Propor outro' }));
    const dialog = screen.getByRole('dialog', { name: 'Propor outro local' });
    expect(dialog).toHaveAccessibleDescription(
      'O vendedor propôs: Ponto de encontro · Cantina · Hoje, 12:00. Diz onde e quando te dá jeito.',
    );
    expect(
      within(dialog)
        .getAllByRole('radio')
        .map((r) => r.getAttribute('value')),
    ).toEqual(['classroom', 'meeting_point']);
    expect(
      within(dialog).getByText('O vendedor confirma ou propõe outro. O pedido continua aceite.'),
    ).toBeInTheDocument();
  });

  it('valida, envia a proposta, fecha a folha e leva o foco ao estado', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Propor outro' }));
    const dialog = screen.getByRole('dialog', { name: 'Propor outro local' });
    // Começa com o local que o comprador tinha pedido.
    expect(within(dialog).getByLabelText('Bloco')).toHaveValue('B');
    await user.clear(within(dialog).getByLabelText('Sala'));
    await user.click(within(dialog).getByRole('button', { name: 'Enviar proposta' }));
    expect(within(dialog).getByText(MESSAGES.roomRequired)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Sala')).toHaveFocus();
    expect(api.proposeLocation).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Sala'), '14');
    await user.type(within(dialog).getByLabelText(/Mensagem/), 'Pode ser às 13:00?');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar proposta' }));
    expect(api.proposeLocation).toHaveBeenCalledWith('o1', {
      mode: 'classroom',
      building: 'B',
      room: '14',
      meetingPoint: null,
      preferredAt: null,
      message: 'Pode ser às 13:00?',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Aceite' })).toHaveFocus(),
    );
  });

  it('uma falha deixa a folha aberta com o erro', async () => {
    const user = userEvent.setup();
    api.proposeLocation.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Propor outro' }));
    const dialog = screen.getByRole('dialog', { name: 'Propor outro local' });
    await user.click(within(dialog).getByRole('button', { name: 'Enviar proposta' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(MESSAGES.generic);
  });
});

describe('OrderPage · hora já passada (C11c)', () => {
  it('não deixa aceitar: só «Propor outro»', async () => {
    const past = detail({
      delivery: { ...detail().delivery, preferredAt: '2026-11-30T08:00:00Z' },
      proposals: detail().proposals.map((p) =>
        p.id === 2 ? { ...p, timeAt: '2026-11-30T08:00:00Z' } : p,
      ),
    });
    api.getMyOrder.mockResolvedValue(past);
    renderOrder();
    const offer = await screen.findByRole('region', { name: 'Proposta do vendedor' });
    expect(
      within(offer).getByText('Ponto de encontro · Cantina · Hoje, 09:00'),
    ).toBeInTheDocument();
    expect(within(offer).getByText('A hora pedida já passou.')).toBeInTheDocument();
    expect(within(offer).queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
    expect(within(offer).getByRole('button', { name: 'Propor outro' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'O vendedor propôs outro local, mas a hora já passou. Propõe uma nova hora.',
      ),
    ).toBeInTheDocument();
  });
});

describe('OrderPage · contactos', () => {
  it.each(['accepted', 'ready_for_handover', 'delivered'] as const)(
    'em %s mostra o contacto com a ligação tel:',
    async (status) => {
      api.getMyOrder.mockResolvedValue(
        detail({ status, agreementStatus: 'agreed', delivery: agreedDelivery }),
      );
      renderOrder();
      const contact = await screen.findByRole('region', { name: 'Contacto do vendedor' });
      const link = await within(contact).findByRole('link', { name: /Ana/ });
      expect(link).toHaveAttribute('href', 'tel:923456789');
      expect(link).toHaveTextContent('923 456 789');
      expect(
        within(contact).getByText(
          'Partilhado porque o pedido foi aceite. Só serve para este pedido.',
        ),
      ).toBeInTheDocument();
      expect(api.getOrderContacts).toHaveBeenCalledWith('o1');
    },
  );

  it.each(['pending_seller', 'completed', 'rejected', 'cancelled'] as const)(
    'em %s não pede nem mostra o contacto',
    async (status) => {
      api.getMyOrder.mockResolvedValue(detail({ status, agreementStatus: 'buyer_proposed' }));
      renderOrder();
      await statusHeading();
      expect(
        screen.queryByRole('region', { name: 'Contacto do vendedor' }),
      ).not.toBeInTheDocument();
      expect(api.getOrderContacts).not.toHaveBeenCalled();
    },
  );
});

describe('OrderPage · cancelar (C11c)', () => {
  it('abre a folha, envia o motivo e leva o foco ao estado', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Cancelar pedido' }));
    expect(
      screen.getByText('Podes cancelar até à entrega. O stock volta para a loja.'),
    ).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Cancelar o pedido?' });
    expect(dialog).toHaveAccessibleDescription(
      'A Doces da Ana é avisada e os produtos voltam para a loja. Não tens nada a pagar.',
    );
    expect(
      within(dialog).getByText('Até 280 caracteres. O vendedor vê este motivo.'),
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Porquê\?/), '  já não preciso ');
    api.getMyOrder.mockResolvedValue(detail({ status: 'cancelled', cancelledBy: 'buyer' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(api.cancelOrderAsBuyer).toHaveBeenCalledWith('o1', 'já não preciso');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Cancelado' })).toHaveFocus(),
    );
    expect(screen.getByText('Cancelaste este pedido.')).toBeInTheDocument();
  });

  it('sem motivo envia undefined; «Manter o pedido» fecha sem cancelar', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Cancelar pedido' }));
    await user.click(screen.getByRole('button', { name: 'Manter o pedido' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.cancelOrderAsBuyer).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cancelar pedido' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Cancelar pedido' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar pedido' }));
    expect(api.cancelOrderAsBuyer).toHaveBeenCalledWith('o1', undefined);
  });

  it('um INVALID_TRANSITION fecha a folha, relê e anuncia', async () => {
    const user = userEvent.setup();
    api.cancelOrderAsBuyer.mockRejectedValue(
      new RpcError(MESSAGES.orderChanged, 'INVALID_TRANSITION'),
    );
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Cancelar pedido' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar pedido' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(MESSAGES.orderChanged),
    );
    await waitFor(() => expect(api.getMyOrder).toHaveBeenCalledTimes(2));
  });

  it.each(['delivered', 'completed', 'rejected', 'cancelled'] as const)(
    'em %s não há «Cancelar pedido»',
    async (status) => {
      api.getMyOrder.mockResolvedValue(
        detail({ status, agreementStatus: 'agreed', delivery: agreedDelivery }),
      );
      renderOrder();
      await statusHeading();
      expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument();
    },
  );

  it('em A aguardar mostra o local pedido e deixa cancelar', async () => {
    api.getMyOrder.mockResolvedValue(
      detail({
        status: 'pending_seller',
        agreementStatus: 'buyer_proposed',
        acceptedAt: null,
        lastProposalId: 1,
        delivery: { ...agreedDelivery, agreedAt: null, preferredAt: null },
        proposals: [detail().proposals[0]!],
        events: [detail().events[0]!],
      }),
    );
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('A aguardar');
    const offer = screen.getByRole('region', { name: 'Local pedido' });
    expect(within(offer).getByText('Entrega na sala · B · 12')).toBeInTheDocument();
    expect(within(offer).getByText('O mais cedo possível')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar pedido' })).toBeInTheDocument();
  });
});

describe('OrderPage · entregue (C12)', () => {
  beforeEach(() => {
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'delivered', agreementStatus: 'agreed', delivery: agreedDelivery }),
    );
  });

  it('mostra o aviso dos 2 dias e o local combinado', async () => {
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Entregue');
    expect(
      screen.getByText(
        'Se não confirmares, o pedido fica concluído automaticamente daqui a 2 dias.',
      ),
    ).toBeInTheDocument();
    const offer = screen.getByRole('region', { name: 'Local combinado' });
    expect(within(offer).getByText('Combinado')).toBeInTheDocument();
    expect(within(offer).getByText('Entrega na sala · B · 12')).toBeInTheDocument();
    expect(within(offer).getByText('Hoje, 12:00')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Depois de confirmares, podes avaliar a loja. Um pedido entregue já não pode ser cancelado.',
      ),
    ).toBeInTheDocument();
  });

  it('«Confirmar que recebi» chama confirmReceived', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Confirmar que recebi' }));
    expect(api.confirmReceived).toHaveBeenCalledWith('o1');
  });

  it('«Tive um problema» abre a folha com os motivos do pedido (C12b)', async () => {
    const user = userEvent.setup();
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Tive um problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tive um problema' });
    expect(within(dialog).getByRole('radio', { name: 'Não recebi o pedido' })).toBeInTheDocument();
    expect(soon.comingSoon).not.toHaveBeenCalled();
  });
});

describe('OrderPage · terminados (C13)', () => {
  it('rejeitado, com o motivo e o que tinhas pedido', async () => {
    api.getMyOrder.mockResolvedValue(
      detail({
        status: 'rejected',
        agreementStatus: 'buyer_proposed',
        rejectedReason: 'Hoje já não temos gelados de manga.',
        events: [
          detail().events[0]!,
          { type: 'rejected', actorRole: 'seller', createdAt: '2026-11-30T08:30:00Z' },
        ],
      }),
    );
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Rejeitado');
    expect(
      screen.getByText('O vendedor não pôde aceitar o teu pedido. Não tens nada a pagar.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Hoje já não temos gelados de manga.')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'O que tinhas pedido' });
    expect(within(summary).getByText('Ponto de encontro · Cantina')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Passos do pedido' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Procurar outro produto' })).toHaveAttribute(
      'href',
      '/explorar',
    );
    expect(screen.getByRole('link', { name: 'Ver a loja' })).toHaveAttribute(
      'href',
      '/loja/doces-da-ana',
    );
    expect(
      within(screen.getByRole('region', { name: 'Histórico' })).getAllByRole('listitem')[0],
    ).toHaveTextContent('Hoje, 09:30 · O vendedor rejeitou o pedido.');
  });

  it('cancelado por ti, com o teu motivo', async () => {
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'cancelled', cancelledBy: 'buyer', cancelReasonText: 'Já não preciso.' }),
    );
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Cancelado');
    expect(screen.getByText('Cancelaste este pedido.')).toBeInTheDocument();
    expect(screen.getByText('Já não preciso.')).toBeInTheDocument();
  });

  it('cancelado pelo vendedor, com o motivo obrigatório', async () => {
    api.getMyOrder.mockResolvedValue(
      detail({
        status: 'cancelled',
        cancelledBy: 'seller',
        cancelReasonCode: 'buyer_no_show',
        cancelReasonText: 'Esperei 20 minutos.',
      }),
    );
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Cancelado');
    expect(screen.getByText('O vendedor cancelou o pedido na entrega.')).toBeInTheDocument();
    expect(screen.getByText('Não apareceste na entrega. Esperei 20 minutos.')).toBeInTheDocument();
  });

  it('concluído com prazo e sem avaliação: o cartão «Avaliar esta compra» (C14)', async () => {
    api.getMyOrder.mockResolvedValue(completed());
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Concluído');
    expect(screen.getByRole('heading', { level: 2, name: 'Como correu?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Avaliar esta compra' })).toHaveAttribute(
      'href',
      '/pedidos/A3F2K9/avaliar',
    );
    expect(screen.getByRole('button', { name: 'Tive um problema' })).toBeInTheDocument();
  });

  it('concluído e avaliado: mostra a tua avaliação, sem «Avaliar» (C14)', async () => {
    api.getMyOrder.mockResolvedValue(
      completed({ review: { rating: 4, comment: 'Bolo bom.', createdAt: NOW.toISOString() } }),
    );
    renderOrder();
    const card = (await screen.findByRole('heading', { name: 'A tua avaliação' })).closest(
      'section',
    )!;
    expect(within(card).getByText('4 de 5 · Bom')).toBeInTheDocument();
    expect(within(card).getByText('Bolo bom.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Avaliar esta compra' })).toBeNull();
  });

  it('concluído há mais de 30 dias: sem «Avaliar» nem «Tive um problema», com o aviso', async () => {
    const past = new Date(NOW.getTime() - 60_000).toISOString();
    api.getMyOrder.mockResolvedValue(completed({ reviewDeadline: past, reportDeadline: past }));
    renderOrder();
    expect(
      await screen.findByText(
        'Já não dá para avaliar nem denunciar este pedido: passaram mais de 30 dias.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Avaliar esta compra' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tive um problema' })).toBeNull();
  });

  it('cancelado há menos de 30 dias tem «Tive um problema»; rejeitado não', async () => {
    const future = new Date(NOW.getTime() + 86_400_000).toISOString();
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'cancelled', cancelledBy: 'buyer', reportDeadline: future }),
    );
    const { unmount } = renderOrder();
    expect(await screen.findByRole('button', { name: 'Tive um problema' })).toBeInTheDocument();
    unmount();
    api.getMyOrder.mockResolvedValue(
      detail({
        status: 'rejected',
        acceptedAt: null,
        rejectedReason: 'Esgotou.',
        reportDeadline: future,
      }),
    );
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Rejeitado');
    expect(screen.queryByRole('button', { name: 'Tive um problema' })).toBeNull();
  });

  it('aceite (em curso) não tem «Tive um problema»', async () => {
    renderOrder();
    expect(await statusHeading()).toHaveTextContent('Aceite');
    expect(screen.queryByRole('button', { name: 'Tive um problema' })).toBeNull();
  });
});

describe('OrderPage · não encontrado', () => {
  it('mostra o estado vazio', async () => {
    api.getMyOrder.mockResolvedValue(null);
    renderOrder('ZZZZZZ');
    expect(
      await screen.findByRole('heading', { level: 1, name: MESSAGES.notFound }),
    ).toBeInTheDocument();
    expect(screen.getByText('Este pedido não existe ou não é teu.')).toBeInTheDocument();
  });
});

describe('OrderPage · revisão da Task 9', () => {
  it('a região de estado existe sempre e anuncia «Este pedido mudou.» duas vezes seguidas', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.orderChanged, 'STALE_PROPOSAL'));
    renderOrder();
    await statusHeading();
    const region = screen.getByRole('status');
    expect(region).toHaveTextContent('');
    await user.click(screen.getByRole('button', { name: 'Aceitar' }));
    await waitFor(() => expect(region).toHaveTextContent(MESSAGES.orderChanged));
    await user.click(screen.getByRole('button', { name: 'Aceitar' }));
    // O mesmo nó: o texto é limpo e volta a ser escrito.
    await waitFor(() => expect(api.agreeLocation).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('status')).toBe(region));
    await waitFor(() => expect(region).toHaveTextContent(MESSAGES.orderChanged));
  });

  it('o aviso some quando uma folha abre', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.generic);
    await user.click(screen.getByRole('button', { name: 'Propor outro' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('o aviso some quando o pedido muda de estado por outra via', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    const { queryClient } = renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'ready_for_handover', agreementStatus: 'agreed', delivery: agreedDelivery }),
    );
    await queryClient.invalidateQueries();
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Pronto' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('«Propor outro» fica desativado enquanto «Aceitar» está a correr', async () => {
    const user = userEvent.setup();
    api.agreeLocation.mockReturnValue(new Promise(() => {}));
    renderOrder();
    await user.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(screen.getByRole('button', { name: 'Propor outro' })).toBeDisabled();
  });

  it('concluído: os cinco passos feitos, nenhum atual', async () => {
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'completed', agreementStatus: 'agreed', delivery: agreedDelivery }),
    );
    renderOrder();
    const steps = await screen.findByRole('list', { name: 'Passos do pedido' });
    const items = within(steps).getAllByRole('listitem');
    expect(items.filter((i) => i.hasAttribute('aria-current'))).toHaveLength(0);
    expect(items.every((i) => i.querySelector('svg'))).toBe(true);
  });
});

describe('OrderPage · mudar o local combinado', () => {
  it('em Aceite com o local combinado, «Mudar o local» abre a folha e propõe', async () => {
    const user = userEvent.setup();
    api.getMyOrder.mockResolvedValue(
      detail({ status: 'accepted', agreementStatus: 'agreed', delivery: agreedDelivery }),
    );
    renderOrder();
    const offer = await screen.findByRole('region', { name: 'Local combinado' });
    await user.click(within(offer).getByRole('button', { name: 'Mudar o local' }));
    const dialog = screen.getByRole('dialog', { name: 'Mudar o local' });
    expect(dialog).toHaveAccessibleDescription(
      'Combinado: Entrega na sala · B · 12 · Hoje, 12:00. Se propuseres outro, o vendedor tem de aceitar antes de preparar a entrega.',
    );
    expect(within(dialog).getByLabelText('Sala')).toHaveValue('12');
    await user.clear(within(dialog).getByLabelText('Sala'));
    await user.type(within(dialog).getByLabelText('Sala'), '20');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar proposta' }));
    expect(api.proposeLocation).toHaveBeenCalledWith('o1', {
      mode: 'classroom',
      building: 'B',
      room: '20',
      meetingPoint: null,
      preferredAt: null,
      message: null,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each(['ready_for_handover', 'delivered', 'completed'] as const)(
    'em %s não há «Mudar o local»',
    async (status) => {
      api.getMyOrder.mockResolvedValue(
        detail({ status, agreementStatus: 'agreed', delivery: agreedDelivery }),
      );
      renderOrder();
      await screen.findByRole('region', { name: 'Local combinado' });
      expect(screen.queryByRole('button', { name: 'Mudar o local' })).not.toBeInTheDocument();
    },
  );
});
