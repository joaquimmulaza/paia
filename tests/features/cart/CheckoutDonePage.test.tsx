import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderSummary } from '@/features/orders/types';
import { MESSAGES } from '@/lib/errors';
import { formatKz } from '@/lib/format';
import { renderRoutes } from '../../utils/renderRoutes';

const orders = vi.hoisted(() => ({ listMyOrders: vi.fn() }));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...orders,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { CheckoutDonePage } from '@/features/cart/CheckoutDonePage';

function order(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: 'o1',
    code: 'A3F2K9',
    status: 'pending_seller',
    agreementStatus: 'proposed',
    storeName: 'Doces da Ana',
    storeSlug: 'doces-da-ana',
    totalKz: 4200,
    itemCount: 2,
    mode: 'classroom',
    building: 'B',
    room: '12',
    meetingPoint: null,
    needsAction: false,
    createdAt: '2026-11-30T09:10:00Z',
    checkoutGroupId: 'g1',
    ...overrides,
  } as OrderSummary;
}

function renderDone(group = 'g1') {
  return renderRoutes(
    [
      { path: '/pedidos/enviados/:grupo', element: <CheckoutDonePage /> },
      { path: '/pedidos', element: <p>Página Pedidos</p> },
      { path: '/', element: <p>Página Início</p> },
    ],
    `/pedidos/enviados/${group}`,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  orders.listMyOrders.mockResolvedValue({
    items: [
      order(),
      order({
        id: 'o2',
        code: 'B7K1M2',
        storeName: 'Salgados do Bloco',
        storeSlug: 'salgados-do-bloco',
        totalKz: 500,
        itemCount: 1,
        mode: 'meeting_point',
        building: null,
        room: null,
        meetingPoint: 'Cantina',
      }),
      order({ id: 'o3', code: 'ZZZZZZ', storeName: 'Outra loja', checkoutGroupId: 'g0' }),
    ],
    next: null,
  });
});

describe('CheckoutDonePage (C09)', () => {
  it('mostra só os pedidos do grupo, lidos dos pedidos em curso', async () => {
    renderDone();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pedidos enviados' }),
    ).toBeInTheDocument();
    expect(orders.listMyOrders).toHaveBeenCalledWith('active', undefined);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enviámos 2 pedidos. Cada vendedor vai aceitar ou recusar o seu. Recebes uma notificação quando responderem.',
    );
    const ana = screen.getByRole('link', { name: /Doces da Ana/ });
    expect(ana).toHaveAttribute('href', '/pedidos/A3F2K9');
    expect(within(ana).getByText('A aguardar')).toBeInTheDocument();
    expect(within(ana).getByText('Pedido #A3F2K9 · 2 produtos')).toBeInTheDocument();
    expect(within(ana).getByText('Entrega na sala · B · 12')).toBeInTheDocument();
    expect(ana.textContent).toContain(formatKz(4200));
    const bloco = screen.getByRole('link', { name: /Salgados do Bloco/ });
    expect(within(bloco).getByText('Pedido #B7K1M2 · 1 produto')).toBeInTheDocument();
    expect(within(bloco).getByText('Ponto de encontro · Cantina')).toBeInTheDocument();
    expect(screen.queryByText('Outra loja')).not.toBeInTheDocument();
  });

  it('o que acontece a seguir e as duas saídas', async () => {
    renderDone();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('heading', { name: 'O que acontece a seguir' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver os meus pedidos' })).toHaveAttribute(
      'href',
      '/pedidos',
    );
    expect(screen.getByRole('link', { name: 'Continuar a explorar' })).toHaveAttribute('href', '/');
  });

  it('um só pedido usa o singular', async () => {
    orders.listMyOrders.mockResolvedValue({ items: [order()], next: null });
    renderDone();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pedido enviado' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enviámos 1 pedido. O vendedor vai aceitar ou recusar. Recebes uma notificação quando responder.',
    );
  });

  it('um grupo alheio ou desconhecido: «Não encontrámos o que procuras.»', async () => {
    renderDone('outro');
    expect(
      await screen.findByRole('heading', { level: 1, name: MESSAGES.notFound }),
    ).toBeInTheDocument();
  });
});
