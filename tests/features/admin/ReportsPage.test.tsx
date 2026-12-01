import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportDetail, ReportSummary } from '@/features/admin/moderation-types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const api = vi.hoisted(() => ({
  listReports: vi.fn(),
  getReport: vi.fn(),
  resolveReport: vi.fn(),
  countOpenReports: vi.fn(),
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

import { ReportsPage } from '@/features/admin/ReportsPage';
import { renderRoutes } from '../../utils/renderRoutes';

function summary(over: Partial<ReportSummary> & Pick<ReportSummary, 'id'>): ReportSummary {
  return {
    targetKind: 'product',
    targetLabel: 'Gelado de manga',
    storeName: 'Gelados Fresquinhos',
    orderCode: null,
    reason: 'expired',
    createdAt: '2026-12-01T08:50:00Z',
    resolutionCode: null,
    resolvedAt: null,
    ...over,
  };
}

function detail(over: Partial<ReportDetail> = {}): ReportDetail {
  return {
    id: 'r1',
    targetKind: 'product',
    targetLabel: 'Gelado de manga',
    productId: 'p1',
    reviewId: null,
    store: { id: 's1', name: 'Gelados Fresquinhos', slug: 'gelados', status: 'approved' },
    productStatus: 'visible',
    review: null,
    order: null,
    reason: 'expired',
    description: 'Data passada há dois dias.',
    createdAt: '2026-12-01T08:50:00Z',
    status: 'open',
    resolutionCode: null,
    internalNote: null,
    resolvedAt: null,
    resolvedByName: null,
    othersOpen: 1,
    contextOpen: 0,
    ...over,
  };
}

const OPEN = [
  summary({ id: 'r1' }),
  summary({
    id: 'r2',
    targetKind: 'user',
    targetLabel: 'Marta S.',
    storeName: 'Doces da Ana',
    orderCode: 'E2K9M4',
    reason: 'no_show',
  }),
];

function mount() {
  return renderRoutes([{ path: '/admin/denuncias', element: <ReportsPage /> }], '/admin/denuncias');
}

beforeEach(() => {
  vi.clearAllMocks();
  api.countOpenReports.mockResolvedValue(2);
  api.listReports.mockImplementation(async (status: string) => ({
    items: status === 'open' ? OPEN : [],
    next: null,
  }));
  api.getReport.mockImplementation(async (id: string) =>
    id === 'r2'
      ? detail({
          id: 'r2',
          targetKind: 'user',
          targetLabel: 'Marta S.',
          productId: null,
          productStatus: null,
          reason: 'no_show',
          order: { code: 'E2K9M4', status: 'cancelled' },
          othersOpen: 0,
          contextOpen: 1,
        })
      : detail(),
  );
});

describe('ReportsPage (A04, A04b)', () => {
  it('mostra os separadores com o número, a lista e o detalhe da primeira', async () => {
    mount();
    expect(await screen.findByRole('button', { name: 'Abertas · 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const list = await screen.findByRole('region', { name: 'Lista de denúncias' });
    expect(within(list).getByRole('button', { name: 'Gelado de manga' })).toBeInTheDocument();
    expect(within(list).getByText('Produto · Gelados Fresquinhos')).toBeInTheDocument();
    expect(within(list).getByText('Comprador · pedido #E2K9M4')).toBeInTheDocument();
    const box = await screen.findByRole('region', {
      name: /Gelado de manga · Gelados Fresquinhos/,
    });
    expect(within(box).getByText('Fora da validade ou estragado')).toBeInTheDocument();
    expect(within(box).getByText('Data passada há dois dias.')).toBeInTheDocument();
    expect(within(box).getByText('1 outra aberta sobre isto')).toBeInTheDocument();
    expect(within(box).getByRole('radio', { name: 'Ocultar o produto' })).toBeInTheDocument();
    expect(within(box).getByRole('radio', { name: 'Sem ação' })).toBeInTheDocument();
  });

  it('uma pessoa tem «Aviso registado» e «Sem ação», e o contexto noutros pedidos', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Marta S.' }));
    const box = await screen.findByRole('region', { name: /Marta S\./ });
    expect(within(box).getByRole('radio', { name: /Aviso registado/ })).toBeInTheDocument();
    expect(within(box).queryByRole('radio', { name: /Ocultar/ })).toBeNull();
    expect(
      within(box).getByText('Sobre esta pessoa, noutros pedidos: 1 aberta'),
    ).toBeInTheDocument();
  });

  it('sem decisão: erro e foco nas decisões', async () => {
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    expect(within(box).getByText('Escolhe uma decisão.')).toBeInTheDocument();
    expect(within(box).getAllByRole('radio')[0]).toHaveFocus();
    expect(api.resolveReport).not.toHaveBeenCalled();
  });

  it('ocultar sem motivo: erro e foco no motivo', async () => {
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('radio', { name: 'Ocultar o produto' }));
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    const reason = within(box).getByRole('textbox', { name: 'Motivo para o dono' });
    expect(reason).toHaveFocus();
    expect(within(box).getByText(MESSAGES.moderationReasonRequired)).toBeInTheDocument();
  });

  it('o produto já está oculto: resolver não pede motivo e só fecha', async () => {
    api.getReport.mockResolvedValue(detail({ productStatus: 'hidden' }));
    api.resolveReport.mockResolvedValue(1);
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('radio', { name: 'Ocultar o produto' }));
    expect(within(box).queryByRole('textbox', { name: 'Motivo para o dono' })).toBeNull();
    expect(
      within(box).getByText('Já está oculto. Resolver só fecha as denúncias.'),
    ).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    expect(api.resolveReport).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', resolution: 'hidden', ownerReason: undefined }),
    );
  });

  it('«Sem ação» sem nota: erro e foco na nota', async () => {
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('radio', { name: 'Sem ação' }));
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    expect(within(box).getByRole('textbox', { name: /Nota interna/ })).toHaveFocus();
    expect(within(box).getByText(MESSAGES.noteRequired)).toBeInTheDocument();
  });

  it('resolve, avisa quantas fechou e passa à seguinte', async () => {
    api.resolveReport.mockResolvedValue(2);
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('radio', { name: 'Ocultar o produto' }));
    await user.type(
      within(box).getByRole('textbox', { name: 'Motivo para o dono' }),
      'Fora da validade',
    );
    api.listReports.mockImplementation(async (status: string) => ({
      items: status === 'open' ? [OPEN[1]] : [],
      next: null,
    }));
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    expect(api.resolveReport).toHaveBeenCalledWith({
      id: 'r1',
      resolution: 'hidden',
      ownerReason: 'Fora da validade',
      suspensionReason: undefined,
      internalNote: '',
    });
    expect(toast.success).toHaveBeenCalledWith('Resolvemos 2 denúncias.');
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: /Marta S\./ })).toHaveFocus(),
    );
  });

  it('outra pessoa decidiu primeiro: aviso e relê a lista', async () => {
    api.resolveReport.mockRejectedValue(
      new RpcError(MESSAGES.reportAlreadyDecided, 'ALREADY_DECIDED'),
    );
    const user = userEvent.setup();
    mount();
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    await user.click(within(box).getByRole('radio', { name: 'Sem ação' }));
    await user.type(within(box).getByRole('textbox', { name: /Nota interna/ }), 'x');
    const calls = api.listReports.mock.calls.length;
    await user.click(within(box).getByRole('button', { name: 'Resolver denúncia' }));
    expect(toast.error).toHaveBeenCalledWith(MESSAGES.reportAlreadyDecided);
    await waitFor(() => expect(api.listReports.mock.calls.length).toBeGreaterThan(calls));
  });

  it('as resolvidas mostram a decisão e quem decidiu; sem abertas, o vazio', async () => {
    api.listReports.mockImplementation(async (status: string) => ({
      items: status === 'resolved' ? [summary({ id: 'r9', resolutionCode: 'hidden' })] : [],
      next: null,
    }));
    api.countOpenReports.mockResolvedValue(0);
    api.getReport.mockResolvedValue(
      detail({
        id: 'r9',
        status: 'resolved',
        resolutionCode: 'hidden',
        resolvedByName: 'Ana P.',
        resolvedAt: '2026-11-30T18:40:00Z',
        internalNote: 'Duas denúncias.',
      }),
    );
    const user = userEvent.setup();
    mount();
    expect(await screen.findByText('Não há denúncias abertas.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resolvidas' }));
    const box = await screen.findByRole('region', { name: /Gelado de manga/ });
    expect(within(box).getByText('Produto ocultado')).toBeInTheDocument();
    expect(within(box).getByText(/Ana P\./)).toBeInTheDocument();
    expect(within(box).getByText('Duas denúncias.')).toBeInTheDocument();
    expect(within(box).queryByRole('button', { name: 'Resolver denúncia' })).toBeNull();
  });
});
