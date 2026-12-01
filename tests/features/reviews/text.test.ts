import { describe, expect, it } from 'vitest';
import { buyerActions, sellerCanReport } from '@/features/reviews/order-actions';
import { ratingText, reviewAgo, reviewUntil } from '@/features/reviews/text';

const NOW = new Date('2026-12-01T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const DAY = 86_400_000;

describe('reviewAgo (C04b)', () => {
  it.each([
    [ago(3_600_000), 'hoje'],
    [ago(DAY + 1000), 'há 1 dia'],
    [ago(2 * DAY), 'há 2 dias'],
    [ago(7 * DAY), 'há 1 semana'],
    [ago(20 * DAY), 'há 2 semanas'],
    [ago(35 * DAY), 'há 1 mês'],
    [ago(100 * DAY), 'há 3 meses'],
    [ago(400 * DAY), 'há mais de um ano'],
  ])('%s → %s', (iso, text) => {
    expect(reviewAgo(iso, NOW)).toBe(text);
  });
});

describe('ratingText (K05, X04)', () => {
  it.each([
    [1, '1 de 5 · Muito mau'],
    [2, '2 de 5 · Mau'],
    [3, '3 de 5 · Razoável'],
    [4, '4 de 5 · Bom'],
    [5, '5 de 5 · Excelente'],
  ])('%i → %s', (n, text) => {
    expect(ratingText(n)).toBe(text);
  });
});

describe('reviewUntil (C14)', () => {
  it('diz até quando se pode avaliar, no dia de Luanda', () => {
    expect(reviewUntil('2026-12-30T23:30:00Z')).toBe(
      'Até 31 de dezembro (30 dias depois da conclusão).',
    );
  });
});

describe('orderActions (C12, C13, C14, V09d)', () => {
  const NOW2 = new Date('2026-12-01T12:00:00Z');
  const future = '2026-12-20T00:00:00Z';
  const past = '2026-11-30T00:00:00Z';
  const base = { review: null, reviewDeadline: null, reportDeadline: null, acceptedAt: null };

  it.each([
    ['delivered', {}, false, true],
    ['completed', { reviewDeadline: future, reportDeadline: future }, true, true],
    ['completed', { reviewDeadline: past, reportDeadline: past }, false, false],
    [
      'completed',
      {
        reviewDeadline: future,
        reportDeadline: future,
        review: { rating: 4, comment: null, createdAt: past },
      },
      false,
      true,
    ],
    ['cancelled', { reportDeadline: future }, false, true],
    ['cancelled', { reportDeadline: past }, false, false],
    ['rejected', { reportDeadline: future }, false, false],
    ['accepted', {}, false, false],
  ] as const)('comprador, %s %j: avaliar %s, problema %s', (status, extra, review, problem) => {
    const o = { ...base, status, ...extra };
    expect(buyerActions(o, NOW2)).toEqual({ canReview: review, canReport: problem });
  });

  it.each([
    ['pending_seller', {}, false],
    ['accepted', { acceptedAt: past }, true],
    ['delivered', { acceptedAt: past }, true],
    ['completed', { acceptedAt: past, reportDeadline: future }, true],
    ['completed', { acceptedAt: past, reportDeadline: past }, false],
    ['cancelled', { acceptedAt: past, reportDeadline: future }, true],
    ['cancelled', { reportDeadline: future }, false],
    ['rejected', { reportDeadline: future }, false],
  ] as const)('vendedor, %s %j: denunciar %s', (status, extra, report) => {
    expect(sellerCanReport({ ...base, status, ...extra }, NOW2)).toBe(report);
  });
});
