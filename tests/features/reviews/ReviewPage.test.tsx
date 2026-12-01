import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { renderRoutes } from '../../utils/renderRoutes';
import { agreedDelivery, detail, NOW } from '../orders/fixtures';

const orders = vi.hoisted(() => ({ getMyOrder: vi.fn() }));
vi.mock('@/features/orders/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/orders/api')>()),
  ...orders,
}));
const reviews = vi.hoisted(() => ({ createReview: vi.fn(), listStoreReviews: vi.fn() }));
vi.mock('@/features/reviews/api', () => reviews);
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { ReviewPage } from '@/features/reviews/ReviewPage';

const future = new Date(NOW.getTime() + 20 * 86_400_000).toISOString();
function completed(overrides: Parameters<typeof detail>[0] = {}) {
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

function renderReview() {
  return renderRoutes(
    [
      {
        path: '/pedidos/:codigo/avaliar',
        element: (
          <>
            <ReviewPage />
            <Toaster />
          </>
        ),
      },
      {
        path: '/pedidos/:codigo',
        element: (
          <>
            <p>Página do pedido</p>
            <Toaster />
          </>
        ),
      },
    ],
    '/pedidos/A3F2K9/avaliar',
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  orders.getMyOrder.mockResolvedValue(completed());
});
afterEach(() => vi.useRealTimers());

describe('ReviewPage (K05, K05b)', () => {
  it('mostra a loja, o pedido, a nota e o comentário', async () => {
    renderReview();
    expect(await screen.findByRole('heading', { level: 1, name: 'Avaliar' })).toBeInTheDocument();
    expect(await screen.findByText('Doces da Ana')).toBeInTheDocument();
    expect(screen.getByText('Pedido #A3F2K9 · Concluído')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'A tua nota' });
    expect(within(group).getAllByRole('button')).toHaveLength(5);
    expect(screen.getByRole('textbox', { name: /Comentário/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agora não' })).toHaveAttribute(
      'href',
      '/pedidos/A3F2K9',
    );
  });

  it('escolher a nota marca o botão e anuncia o resumo', async () => {
    const user = userEvent.setup();
    renderReview();
    const four = await screen.findByRole('button', { name: '4 de 5' });
    await user.click(four);
    expect(four).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('4 de 5 · Bom');
  });

  it('publicar sem nota mostra o erro e foca a primeira nota', async () => {
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole('button', { name: 'Publicar avaliação' }));
    expect(screen.getByText(MESSAGES.invalidRating)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 de 5' })).toHaveFocus();
    expect(reviews.createReview).not.toHaveBeenCalled();
  });

  it('publica e volta ao pedido com o aviso', async () => {
    reviews.createReview.mockResolvedValue({
      rating: 4,
      comment: 'Bom',
      createdAt: NOW.toISOString(),
    });
    const user = userEvent.setup();
    const { router } = renderReview();
    await user.click(await screen.findByRole('button', { name: '4 de 5' }));
    await user.type(screen.getByRole('textbox', { name: /Comentário/ }), 'Bom');
    expect(screen.getByText('3 de 500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publicar avaliação' }));
    expect(reviews.createReview).toHaveBeenCalledWith('o1', 4, 'Bom');
    expect(await screen.findByText('Avaliação publicada. Obrigado!')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/pedidos/A3F2K9');
  });

  it('ALREADY_REVIEWED volta ao pedido com o texto', async () => {
    reviews.createReview.mockRejectedValue(
      new RpcError(MESSAGES.alreadyReviewed, 'ALREADY_REVIEWED'),
    );
    const user = userEvent.setup();
    const { router } = renderReview();
    await user.click(await screen.findByRole('button', { name: '5 de 5' }));
    await user.click(screen.getByRole('button', { name: 'Publicar avaliação' }));
    expect(await screen.findByText(MESSAGES.alreadyReviewed)).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/pedidos/A3F2K9'));
  });

  it('um erro de rede fica num alerta e o formulário continua', async () => {
    reviews.createReview.mockRejectedValue(new RpcError(MESSAGES.generic, 'NETWORK'));
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole('button', { name: '5 de 5' }));
    await user.click(screen.getByRole('button', { name: 'Publicar avaliação' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.generic);
    expect(screen.getByRole('button', { name: 'Publicar avaliação' })).toBeInTheDocument();
  });

  it.each([
    [
      { review: { rating: 4, comment: null, createdAt: NOW.toISOString() } },
      'Já avaliaste este pedido',
    ],
    [{ reviewDeadline: new Date(NOW.getTime() - 1000).toISOString() }, 'Já não dá para avaliar'],
  ])('sem formulário quando já não dá (%j)', async (overrides, title) => {
    orders.getMyOrder.mockResolvedValue(completed(overrides));
    renderReview();
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar avaliação' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver o pedido' })).toHaveAttribute(
      'href',
      '/pedidos/A3F2K9',
    );
  });

  it('o prazo avalia-se ao abrir: passar o prazo enquanto se escreve não tira o formulário', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(NOW);
    orders.getMyOrder.mockResolvedValue(
      completed({ reviewDeadline: new Date(NOW.getTime() + 60_000).toISOString() }),
    );
    renderReview();
    expect(await screen.findByRole('button', { name: 'Publicar avaliação' })).toBeInTheDocument();
    vi.setSystemTime(new Date(NOW.getTime() + 120_000));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole('button', { name: 'Publicar avaliação' })).toBeInTheDocument();
  });

  it('pedido ainda não concluído: sem formulário', async () => {
    orders.getMyOrder.mockResolvedValue(detail());
    renderReview();
    expect(
      await screen.findByRole('heading', { name: 'Ainda não podes avaliar' }),
    ).toBeInTheDocument();
  });
});
