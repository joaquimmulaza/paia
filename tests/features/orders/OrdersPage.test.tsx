import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyOrdersFilter, OrderCursor } from '@/features/orders/types';
import { renderRoutes } from '../../utils/renderRoutes';
import { NOW, summary } from './fixtures';

const api = vi.hoisted(() => ({
  listMyOrders: vi.fn(),
  countMyOrdersNeedingAction: vi.fn(),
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

import { OrdersPage } from '@/features/orders/OrdersPage';

const active = [
  summary(),
  summary({
    id: 'o2',
    code: '9QX4M2',
    status: 'delivered',
    agreementStatus: 'agreed',
    storeName: 'Mimos da Teresa',
    storeSlug: 'mimos-da-teresa',
    totalKz: 1200,
    itemCount: 1,
  }),
  summary({
    id: 'o3',
    code: 'B7K1M2',
    status: 'pending_seller',
    agreementStatus: 'buyer_proposed',
    storeName: 'Salgados do Bloco',
    totalKz: 500,
    itemCount: 1,
    needsAction: false,
  }),
];
const done = [
  summary({
    id: 'o4',
    code: '7HJ2P3',
    status: 'completed',
    agreementStatus: 'agreed',
    storeName: 'Acessórios do Kiko',
    totalKz: 2000,
    itemCount: 1,
    needsAction: false,
    canReview: true,
  }),
  summary({
    id: 'o5',
    code: '6PL9R4',
    status: 'rejected',
    agreementStatus: 'buyer_proposed',
    storeName: 'Gelados Fresquinhos',
    totalKz: 1600,
    itemCount: 2,
    needsAction: false,
  }),
];

function pages(byFilter: Record<MyOrdersFilter, typeof active>) {
  api.listMyOrders.mockImplementation(async (filter: MyOrdersFilter) => ({
    items: byFilter[filter],
    next: null,
  }));
}

function renderOrders(path = '/pedidos') {
  return renderRoutes(
    [
      { path: '/pedidos', element: <OrdersPage /> },
      { path: '/pedidos/:codigo', element: <p>Pedido aberto</p> },
      { path: '/', element: <p>Início</p> },
    ],
    path,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  pages({ active, done });
  api.countMyOrdersNeedingAction.mockResolvedValue(2);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('OrdersPage (C10)', () => {
  it('mostra os separadores, com o número de pedidos em curso', async () => {
    renderOrders();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Os meus pedidos' }),
    ).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Mostrar pedidos' });
    expect(await within(group).findByRole('button', { name: 'Em curso · 3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(group).getByRole('button', { name: 'Terminados' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('cada cartão liga ao pedido, com a etiqueta e a frase de ação', async () => {
    renderOrders();
    const list = await screen.findByRole('list', { name: 'Pedidos em curso' });
    const cards = within(list).getAllByRole('link');
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveAttribute('href', '/pedidos/A3F2K9');
    expect(cards[0]).toHaveTextContent('Doces da Ana');
    expect(cards[0]).toHaveTextContent('Aceite');
    expect(cards[0]).toHaveTextContent('#A3F2K9 · 2 produtos · 4 200 Kz');
    expect(cards[0]).toHaveTextContent('O vendedor propôs outro local. Responde.');
    expect(cards[1]).toHaveTextContent('Entregue');
    expect(cards[1]).toHaveTextContent('Confirma que recebeste.');
    expect(cards[2]).toHaveTextContent('A aguardar');
    expect(cards[2]).toHaveTextContent('Enviado hoje, 09:12. À espera da resposta do vendedor.');
  });

  it('as etiquetas Pronto e Entregue têm as cores do design system', async () => {
    pages({
      active: [
        summary({ status: 'ready_for_handover', agreementStatus: 'agreed', needsAction: false }),
        active[1]!,
      ],
      done: [],
    });
    renderOrders();
    expect(await screen.findByText('Pronto')).toHaveClass('bg-brand', 'text-ink');
    expect(screen.getByText('Entregue')).toHaveClass('bg-ink', 'text-on-ink');
  });

  it('em curso, mostra também os terminados recentemente', async () => {
    const user = userEvent.setup();
    renderOrders();
    const recent = await screen.findByRole('region', { name: 'Terminados recentemente' });
    expect(within(recent).getByText('Acessórios do Kiko')).toBeInTheDocument();
    expect(within(recent).getByText('Rejeitado')).toBeInTheDocument();
    const links = within(recent).getAllByRole('link', { name: 'Avaliar esta compra' });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', `/pedidos/${done[0]!.code}/avaliar`);
    void user;
  });

  it('um concluído que já não se pode avaliar não tem «Avaliar esta compra»', async () => {
    pages({ active: [], done: [{ ...done[0]!, canReview: false }] });
    renderOrders();
    expect(await screen.findByText('Acessórios do Kiko')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Avaliar esta compra' })).toBeNull();
  });

  it('«Terminados» mostra os terminados e fica no endereço', async () => {
    const user = userEvent.setup();
    const { router } = renderOrders();
    await user.click(await screen.findByRole('button', { name: 'Terminados' }));
    expect(router.state.location.search).toBe('?ver=terminados');
    const list = await screen.findByRole('list', { name: 'Pedidos terminados' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Terminados' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(api.listMyOrders).toHaveBeenCalledWith('done', undefined);
  });

  it('«Carregar mais» pede a página seguinte com o cursor', async () => {
    const user = userEvent.setup();
    const cursor: OrderCursor = { createdAt: '2026-11-30T08:12:00Z', id: 'o3' };
    api.listMyOrders.mockImplementation(async (filter: MyOrdersFilter, c?: OrderCursor) => {
      if (filter === 'done') return { items: [], next: null };
      return c
        ? { items: [summary({ id: 'o9', code: 'Q2W3E4', storeName: 'Loja seguinte' })], next: null }
        : { items: active, next: cursor };
    });
    renderOrders();
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    expect(api.listMyOrders).toHaveBeenCalledWith('active', cursor);
    const next = await screen.findByRole('link', { name: /Loja seguinte/ });
    await waitFor(() => expect(next).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('uma falha ao carregar mais deixa a lista e mostra o erro', async () => {
    const user = userEvent.setup();
    const cursor: OrderCursor = { createdAt: '2026-11-30T08:12:00Z', id: 'o3' };
    api.listMyOrders.mockImplementation(async (filter: MyOrdersFilter, c?: OrderCursor) => {
      if (filter === 'done') return { items: [], next: null };
      if (c) throw new Error('Algo correu mal. Tenta outra vez.');
      return { items: active, next: cursor };
    });
    renderOrders();
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo correu mal.');
    expect(screen.getByRole('list', { name: 'Pedidos em curso' })).toBeInTheDocument();
  });

  it('sem pedidos nenhuns, mostra o K06', async () => {
    pages({ active: [], done: [] });
    renderOrders();
    expect(
      await screen.findByRole('heading', { name: 'Ainda não tens pedidos' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Quando fizeres um pedido, acompanhas aqui cada passo até à entrega.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar produtos' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('group', { name: 'Mostrar pedidos' })).not.toBeInTheDocument();
  });

  it('sem pedidos em curso, mas com terminados', async () => {
    pages({ active: [], done });
    renderOrders();
    expect(await screen.findByText('Não tens pedidos em curso.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Em curso · 0' })).toBeInTheDocument();
  });

  it('sem terminados', async () => {
    pages({ active, done: [] });
    renderOrders('/pedidos?ver=terminados');
    expect(await screen.findByText('Ainda não tens pedidos terminados.')).toBeInTheDocument();
  });

  it('tem a navegação com «Pedidos» ativo e o contador', async () => {
    renderOrders();
    const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const tab = within(nav).getByRole('link', { name: /Pedidos/ });
    expect(tab).toHaveAttribute('aria-current', 'page');
    expect(
      await within(tab).findByRole('img', { name: '2 pedidos precisam de ti' }),
    ).toBeInTheDocument();
  });
});
