import { describe, expect, it } from 'vitest';
import { cartSignature, groupByStore, lineProblem } from '@/features/cart/cart-lines';
import { emptyDraft, toProposalInput, validateDraft } from '@/features/cart/delivery';
import { MESSAGES } from '@/lib/errors';
import { BLOCO, line, twoStoreCart } from './fixtures';

// 10:05 em Luanda (UTC+1).
const NOW = new Date('2026-11-30T09:05:00Z');

describe('lineProblem', () => {
  it('nada a corrigir com stock que chega', () => {
    expect(lineProblem(line({ quantity: 2, stock: 2 }))).toBeNull();
  });
  it('indisponível quando já não está à venda', () => {
    expect(lineProblem(line({ available: false, unitPriceKz: null, stock: null }))).toBe(
      'unavailable',
    );
  });
  it('esgotado com stock 0, e acima do stock com menos do que a quantidade', () => {
    expect(lineProblem(line({ stock: 0 }))).toBe('soldout');
    expect(lineProblem(line({ quantity: 3, stock: 1 }))).toBe('over');
  });
});

describe('groupByStore', () => {
  it('agrupa pela ordem das lojas, com o subtotal e o número de linhas', () => {
    const groups = groupByStore(twoStoreCart());
    expect(groups.map((g) => [g.storeName, g.subtotalKz, g.lines.length])).toEqual([
      ['Doces da Ana', 4200, 2],
      ['Salgados do Bloco', 500, 1],
    ]);
  });

  it('o subtotal ignora as linhas indisponíveis', () => {
    const groups = groupByStore([
      line(),
      line({ productId: 'x', available: false, unitPriceKz: null, stock: null }),
    ]);
    expect(groups[0]?.subtotalKz).toBe(3000);
  });

  it('as lojas não se misturam mesmo com linhas intercaladas', () => {
    const groups = groupByStore([
      line(),
      line({ productId: 'b', ...BLOCO }),
      line({ productId: 'c' }),
    ]);
    expect(groups.map((g) => g.lines.map((l) => l.productId))).toEqual([['p-bolo', 'c'], ['b']]);
  });
});

describe('cartSignature', () => {
  it('não depende da ordem e muda com a quantidade', () => {
    const a = twoStoreCart();
    expect(cartSignature([...a].reverse())).toBe(cartSignature(a));
    expect(cartSignature([{ ...a[0]!, quantity: 9 }, ...a.slice(1)])).not.toBe(cartSignature(a));
  });
});

describe('validateDraft', () => {
  it('na sala, pede o bloco e a sala', () => {
    expect(validateDraft({ ...emptyDraft(), building: ' ', room: null }, NOW)).toEqual({
      building: MESSAGES.buildingRequired,
      room: MESSAGES.roomRequired,
    });
  });

  it('no ponto de encontro, pede o sítio; combinar não pede nada', () => {
    expect(validateDraft({ ...emptyDraft(), mode: 'meeting_point' }, NOW)).toEqual({
      meetingPoint: MESSAGES.meetingPointRequired,
    });
    expect(validateDraft({ ...emptyDraft(), mode: 'arrange' }, NOW)).toEqual({});
  });

  it('«Escolher outra hora» exige uma hora de hoje depois de agora', () => {
    const base = { ...emptyDraft(), mode: 'arrange' as const };
    expect(validateDraft({ ...base, customTime: '09:00' }, NOW)).toEqual({
      customTime: MESSAGES.invalidTime,
    });
    expect(validateDraft({ ...base, customTime: '' }, NOW)).toEqual({
      customTime: MESSAGES.invalidTime,
    });
    expect(validateDraft({ ...base, customTime: '18:00' }, NOW)).toEqual({});
  });

  it('uma meia-hora escolhida que já passou também é recusada', () => {
    const draft = {
      ...emptyDraft(),
      mode: 'arrange' as const,
      preferredAt: '2026-11-30T09:00:00.000Z',
    };
    expect(validateDraft(draft, NOW)).toEqual({ preferredAt: MESSAGES.invalidTime });
  });
});

describe('toProposalInput', () => {
  it('limpa os espaços e anula os campos de outras modalidades', () => {
    expect(
      toProposalInput(
        { ...emptyDraft(), building: ' B ', room: '12', meetingPoint: 'Cantina', message: '  ' },
        NOW,
      ),
    ).toEqual({
      mode: 'classroom',
      building: 'B',
      room: '12',
      meetingPoint: null,
      preferredAt: null,
      message: null,
    });
  });

  it('a hora escrita vira o instante de hoje em Luanda', () => {
    const input = toProposalInput(
      { ...emptyDraft(), mode: 'meeting_point', meetingPoint: 'Cantina', customTime: '18:00' },
      NOW,
    );
    expect(input).toMatchObject({ building: null, room: null, meetingPoint: 'Cantina' });
    expect(input.preferredAt).toBe('2026-11-30T17:00:00.000Z');
  });
});
