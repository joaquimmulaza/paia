import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreReview } from '@/features/reviews/types';
import { renderRoutes } from '../../utils/renderRoutes';

const reviews = vi.hoisted(() => ({ listStoreReviews: vi.fn(), createReview: vi.fn() }));
vi.mock('@/features/reviews/api', () => reviews);
const catalog = vi.hoisted(() => ({ getStore: vi.fn() }));
vi.mock('@/features/catalog/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/catalog/api')>()),
  ...catalog,
}));
const auth = vi.hoisted(() => ({
  state: { session: { user: { id: 'u1' } } as null | { user: { id: string } }, loading: false },
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => auth.state }));

import { StoreReviewsSection } from '@/features/reviews/StoreReviewsSection';
import { StoreReviewsPage } from '@/features/reviews/StoreReviewsPage';

const review = (i: number, overrides: Partial<StoreReview> = {}): StoreReview => ({
  id: `r${i}`,
  rating: 5,
  comment: `Comentário ${i}`,
  createdAt: new Date(Date.now() - (i + 1) * 3 * 86_400_000).toISOString(),
  isMine: false,
  ...overrides,
});

const store = {
  id: 's1',
  name: 'Doces da Ana',
  slug: 'doces-da-ana',
  description: null,
  categoryName: null,
  categorySlug: null,
  logoPath: null,
  productCount: 3,
  rating: { avg: 4.8, count: 23 },
  productCategories: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  catalog.getStore.mockResolvedValue(store);
});

function renderSection(rating: { avg: number; count: number } | null) {
  return renderRoutes(
    [
      { path: '/loja/:slug', element: <StoreReviewsSection slug="doces-da-ana" rating={rating} /> },
      { path: '/loja/:slug/avaliacoes', element: <p>Todas</p> },
    ],
    '/loja/doces-da-ana',
  );
}

describe('StoreReviewsSection (C04b)', () => {
  it('sem avaliações não mostra nada e não pede a lista', () => {
    renderSection(null);
    expect(screen.queryByRole('heading', { name: 'Avaliações' })).toBeNull();
    expect(reviews.listStoreReviews).not.toHaveBeenCalled();
  });

  it('com notas mas sem comentários não mostra a secção', async () => {
    reviews.listStoreReviews.mockResolvedValue({ items: [], next: null });
    renderSection({ avg: 4.5, count: 2 });
    await waitFor(() => expect(reviews.listStoreReviews).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Avaliações' })).toBeNull();
  });

  it('mostra as 2 mais recentes, «Ver todas» e «Denunciar» exceto na tua', async () => {
    reviews.listStoreReviews.mockResolvedValue({
      items: [review(0), review(1, { isMine: true }), review(2)],
      next: null,
    });
    renderSection({ avg: 4.8, count: 23 });
    const section = (await screen.findByRole('heading', { name: 'Avaliações' })).closest(
      'section',
    )!;
    const items = within(section).getAllByRole('article');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('5 de 5')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Comentário 0')).toBeInTheDocument();
    expect(within(items[0]!).getByText('há 3 dias')).toBeInTheDocument();
    expect(
      within(items[0]!).getByRole('button', { name: 'Denunciar a avaliação (há 3 dias)' }),
    ).toBeInTheDocument();
    expect(within(items[1]!).queryByRole('button', { name: /Denunciar/ })).toBeNull();
    expect(within(items[1]!).getByText('A tua avaliação')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Ver todas' })).toHaveAttribute(
      'href',
      '/loja/doces-da-ana/avaliacoes',
    );
  });
});

function renderPage() {
  return renderRoutes(
    [{ path: '/loja/:slug/avaliacoes', element: <StoreReviewsPage /> }],
    '/loja/doces-da-ana/avaliacoes',
  );
}

describe('StoreReviewsPage (C04c)', () => {
  it('mostra o título, a loja e as avaliações', async () => {
    reviews.listStoreReviews.mockResolvedValue({ items: [review(0), review(1)], next: null });
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Avaliações' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Doces da Ana')).toBeInTheDocument();
    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('«Carregar mais» pede a página seguinte e leva o foco à primeira nova', async () => {
    reviews.listStoreReviews
      .mockResolvedValueOnce({ items: [review(0), review(1)], next: { createdAt: 'c', id: 'r1' } })
      .mockResolvedValueOnce({ items: [review(2)], next: null });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
    expect(reviews.listStoreReviews).toHaveBeenLastCalledWith('doces-da-ana', {
      createdAt: 'c',
      id: 'r1',
    });
    await waitFor(() => expect(screen.getAllByRole('article')[2]).toHaveFocus());
  });

  it('sem comentários mostra o vazio da C04c', async () => {
    reviews.listStoreReviews.mockResolvedValue({ items: [], next: null });
    renderPage();
    expect(await screen.findByText('Ainda não há comentários nesta loja.')).toBeInTheDocument();
  });

  it('loja que não existe: estado de não encontrada', async () => {
    const { RpcError } = await import('@/lib/rpc');
    const { MESSAGES } = await import('@/lib/errors');
    reviews.listStoreReviews.mockRejectedValue(new RpcError(MESSAGES.notFound, 'NOT_FOUND'));
    catalog.getStore.mockRejectedValue(new Error(MESSAGES.notFound));
    renderPage();
    expect(
      await screen.findByText('Esta loja não existe ou já não está disponível.'),
    ).toBeInTheDocument();
  });
});
