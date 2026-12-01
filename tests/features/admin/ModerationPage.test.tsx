import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModerationProduct, ModerationReview } from '@/features/admin/moderation-types';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';

const api = vi.hoisted(() => ({
  listModerationProducts: vi.fn(),
  listModerationReviews: vi.fn(),
  moderateProduct: vi.fn(),
  moderateReview: vi.fn(),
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

import { ModerationPage } from '@/features/admin/ModerationPage';
import { renderRoutes } from '../../utils/renderRoutes';

const product = (over: Partial<ModerationProduct> = {}): ModerationProduct => ({
  id: 'p1',
  name: 'Gelado de manga',
  storeName: 'Gelados Fresquinhos',
  priceKz: 800,
  moderationStatus: 'visible',
  moderationReason: null,
  openReports: 2,
  topReason: 'expired',
  ...over,
});
const review = (over: Partial<ModerationReview> = {}): ModerationReview => ({
  id: 'v1',
  rating: 1,
  comment: 'Péssimo. Liga-me.',
  storeName: 'Doces da Ana',
  createdAt: '2026-12-01T08:00:00Z',
  moderationStatus: 'visible',
  moderationReason: null,
  openReports: 1,
  ...over,
});

function mount(entry = '/admin/produtos') {
  return renderRoutes([{ path: '/admin/produtos', element: <ModerationPage /> }], entry);
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listModerationProducts.mockResolvedValue([product()]);
  api.listModerationReviews.mockResolvedValue([review()]);
  api.moderateProduct.mockResolvedValue(undefined);
  api.moderateReview.mockResolvedValue(undefined);
});

describe('ModerationPage (A03, A03b)', () => {
  it('produtos: filtro «Com denúncias» por omissão, linha com denúncias e estado', async () => {
    mount();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Produtos e avaliações' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Produtos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const row = (await screen.findByText('Gelado de manga')).closest('tr')!;
    expect(within(row).getByText('Gelados Fresquinhos')).toBeInTheDocument();
    expect(within(row).getByText('2 · Fora da validade ou estragado')).toBeInTheDocument();
    expect(within(row).getByText('Visível')).toBeInTheDocument();
    expect(api.listModerationProducts).toHaveBeenCalledWith('reported', '');
  });

  it('ocultar pede o motivo, envia e relê', async () => {
    const user = userEvent.setup();
    mount();
    const row = (await screen.findByText('Gelado de manga')).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Ocultar Gelado de manga' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Ocultar o produto?' });
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar produto' }));
    expect(within(dialog).getByText(MESSAGES.moderationReasonRequired)).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Motivo' })).toHaveFocus();
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Fora da validade');
    expect(within(dialog).getByText('16 de 280')).toBeInTheDocument();
    const calls = api.listModerationProducts.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar produto' }));
    expect(api.moderateProduct).toHaveBeenCalledWith({
      id: 'p1',
      status: 'hidden',
      reason: 'Fora da validade',
      note: '',
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.listModerationProducts.mock.calls.length).toBeGreaterThan(calls);
  });

  it('mostrar um produto oculto confirma sem motivo', async () => {
    api.listModerationProducts.mockResolvedValue([
      product({ moderationStatus: 'hidden', moderationReason: 'Imitação' }),
    ]);
    const user = userEvent.setup();
    mount();
    const row = (await screen.findByText('Gelado de manga')).closest('tr')!;
    expect(within(row).getByText('Oculto')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Mostrar Gelado de manga' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mostrar o produto?' });
    await user.click(within(dialog).getByRole('button', { name: 'Mostrar produto' }));
    expect(api.moderateProduct).toHaveBeenCalledWith({ id: 'p1', status: 'visible', note: '' });
  });

  it('avaliações: no endereço, sem quem avaliou, e ocultar', async () => {
    const user = userEvent.setup();
    const { router } = mount();
    await user.click(await screen.findByRole('button', { name: 'Avaliações' }));
    expect(router.state.location.search).toBe('?ver=avaliacoes');
    const row = (await screen.findByText(/Péssimo\. Liga-me\./)).closest('tr')!;
    expect(within(row).getByText('1 de 5')).toBeInTheDocument();
    expect(within(row).getByText('Doces da Ana')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: /Ocultar a avaliação de 1 de 5/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Ocultar a avaliação?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Telefone');
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar avaliação' }));
    expect(api.moderateReview).toHaveBeenCalledWith({
      id: 'v1',
      status: 'hidden',
      reason: 'Telefone',
      note: '',
    });
  });

  it('um erro fica no diálogo, que continua aberto', async () => {
    api.moderateProduct.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    const user = userEvent.setup();
    mount();
    const row = (await screen.findByText('Gelado de manga')).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Ocultar Gelado de manga' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'x');
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar produto' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(MESSAGES.generic);
  });

  it('sem produtos com denúncias: o vazio leva a todos os produtos (A03c)', async () => {
    api.listModerationProducts.mockResolvedValue([]);
    const user = userEvent.setup();
    mount();
    expect(await screen.findByText('Não há produtos com denúncias.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Também podes ver todos os produtos e ocultar o que não pode estar no catálogo.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver todos os produtos' }));
    const filter = screen.getByRole('combobox', { name: 'Filtro' });
    expect(filter).toHaveValue('all');
    expect(filter).toHaveFocus();
    await waitFor(() => expect(api.listModerationProducts).toHaveBeenLastCalledWith('all', ''));
    expect(await screen.findByText('Não há produtos.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver todos os produtos' })).toBeNull();
  });

  it('sem avaliações com denúncias: o vazio leva a todas as avaliações (A03c)', async () => {
    api.listModerationReviews.mockResolvedValue([]);
    const user = userEvent.setup();
    mount('/admin/produtos?ver=avaliacoes');
    expect(await screen.findByText('Não há avaliações com denúncias.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Também podes ver todas as avaliações e ocultar as que não cumprem as regras.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver todas as avaliações' }));
    const filter = screen.getByRole('combobox', { name: 'Filtro' });
    expect(filter).toHaveValue('all');
    expect(filter).toHaveFocus();
    await waitFor(() => expect(api.listModerationReviews).toHaveBeenLastCalledWith('all'));
  });
});
