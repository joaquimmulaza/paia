import { describe, expect, it } from 'vitest';
import { ratingText, reviewAgo } from '@/features/reviews/text';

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
