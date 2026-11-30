import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDayTime, formatKz } from '@/lib/format';

describe('formatKz', () => {
  it.each([
    [500, '500 Kz'],
    [1500, '1 500 Kz'],
    [15000, '15 000 Kz'],
    [1234567, '1 234 567 Kz'],
  ])('formata %d', (value, expected) => {
    expect(formatKz(value)).toBe(expected);
  });

  it.each([0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'recusa %s com RangeError',
    (value) => {
      expect(() => formatKz(value)).toThrow(RangeError);
    },
  );
});

describe('formatDateTime', () => {
  it('mostra a hora de Luanda (UTC+1), não a UTC', () => {
    const out = formatDateTime('2026-11-25T09:30:00Z');
    expect(out).toMatch(/25\/11\/(20)?26/);
    expect(out).toContain('10:30');
  });

  it('muda de dia segundo Luanda', () => {
    const out = formatDateTime('2026-11-25T23:30:00Z');
    expect(out).toMatch(/26\/11\/(20)?26/);
    expect(out).toContain('00:30');
  });

  it('recusa datas inválidas com RangeError', () => {
    expect(() => formatDateTime('não é data')).toThrow(RangeError);
  });
});

describe('formatDayTime', () => {
  const now = new Date('2026-11-28T15:00:00+01:00');

  it('hoje em Luanda', () => {
    expect(formatDayTime('2026-11-28T11:00:00Z', now)).toBe('Hoje, 12:00');
  });

  it('ontem em Luanda', () => {
    expect(formatDayTime('2026-11-27T11:00:00Z', now)).toBe('Ontem, 12:00');
  });

  it('antes de ontem, a data curta', () => {
    expect(formatDayTime('2026-11-26T11:00:00Z', now)).toBe('26/11/26, 12:00');
  });

  it('o dia é o de Luanda: 23:30 UTC já é amanhã', () => {
    expect(formatDayTime('2026-11-27T23:30:00Z', now)).toBe('Hoje, 00:30');
  });

  it('recusa datas inválidas com RangeError', () => {
    expect(() => formatDayTime('não é data', now)).toThrow(RangeError);
  });
});
