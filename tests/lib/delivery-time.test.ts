import { afterEach, describe, expect, it, vi } from 'vitest';
import { customTimeToIso, isPast, timeOptions } from '@/lib/delivery-time';

const luanda = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00+01:00`);

afterEach(() => vi.unstubAllEnvs());

describe('timeOptions', () => {
  it('às 09:05 de Luanda: «O mais cedo possível» e 6 meias-horas, a primeira a ≥ 30 min', () => {
    const options = timeOptions(new Date('2026-11-28T09:05:00+01:00'));
    expect(options.map((o) => o.label)).toEqual([
      'O mais cedo possível',
      'Hoje, 10:00',
      'Hoje, 10:30',
      'Hoje, 11:00',
      'Hoje, 11:30',
      'Hoje, 12:00',
      'Hoje, 12:30',
    ]);
    expect(options[0]!.value).toBeNull();
    expect(options[1]!.value).toBe('2026-11-28T09:00:00.000Z');
  });

  it('uma meia-hora exatamente a 30 min de agora conta', () => {
    expect(timeOptions(luanda('09:30'))[1]!.label).toBe('Hoje, 10:00');
  });

  it('às 23:40 de Luanda só há «O mais cedo possível»', () => {
    expect(timeOptions(luanda('23:40'))).toEqual([{ value: null, label: 'O mais cedo possível' }]);
  });

  it('perto da meia-noite pára antes das 00:00', () => {
    expect(timeOptions(luanda('22:10')).map((o) => o.label)).toEqual([
      'O mais cedo possível',
      'Hoje, 23:00',
      'Hoje, 23:30',
    ]);
  });

  it('com o telemóvel noutro fuso, os rótulos e os valores continuam em Luanda', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    const now = new Date('2026-11-28T08:05:00Z'); // 09:05 em Luanda, 05:05 em São Paulo
    const options = timeOptions(now);
    expect(options[1]).toEqual({ value: '2026-11-28T09:00:00.000Z', label: 'Hoje, 10:00' });
    expect(options).toHaveLength(7);
  });

  it('às 23:30 UTC já é amanhã em Luanda: as horas são do dia de Luanda', () => {
    // 00:30 de 29/11 em Luanda: a primeira é 01:00, não 00:00 de 28/11.
    const options = timeOptions(new Date('2026-11-28T23:30:00Z'));
    expect(options[1]).toEqual({ value: '2026-11-29T00:00:00.000Z', label: 'Hoje, 01:00' });
  });
});

describe('customTimeToIso', () => {
  const now = luanda('10:00');

  it('uma hora de hoje em Luanda, depois de agora', () => {
    expect(customTimeToIso('18:30', now)).toBe('2026-11-28T17:30:00.000Z');
  });

  it('uma hora que já passou dá null', () => {
    expect(customTimeToIso('09:00', now)).toBeNull();
  });

  it('agora exato não é depois de agora', () => {
    expect(customTimeToIso('10:00', now)).toBeNull();
  });

  it('não depende do fuso do telemóvel', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    expect(customTimeToIso('18:30', now)).toBe('2026-11-28T17:30:00.000Z');
  });

  it.each(['', '7:30', '24:00', '12:60', 'abc', '12:30:00'])('recusa «%s»', (value) => {
    expect(customTimeToIso(value, now)).toBeNull();
  });
});

describe('isPast', () => {
  const now = luanda('10:00');
  it('«O mais cedo possível» nunca passou', () => expect(isPast(null, now)).toBe(false));
  it('uma hora antes de agora passou', () =>
    expect(isPast('2026-11-28T08:59:00.000Z', now)).toBe(true));
  it('agora exato já passou', () => expect(isPast('2026-11-28T09:00:00.000Z', now)).toBe(true));
  it('uma hora depois de agora não passou', () =>
    expect(isPast('2026-11-28T09:01:00.000Z', now)).toBe(false));
});
