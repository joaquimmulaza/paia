const NBSP = ' ';

/** Kz inteiros positivos, agrupados de 3 em 3 com espaço duro (o Intl em `pt` não agrupa 4 dígitos). */
export function formatKz(value: number): string {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`formatKz: valor inválido (${String(value)})`);
  }
  const grouped = String(value).replace(/\B(?=(\d{3})+$)/g, NBSP);
  return `${grouped}${NBSP}Kz`;
}

const dateTimeFormat = new Intl.DateTimeFormat('pt-AO', {
  timeZone: 'Africa/Luanda',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Data e hora em Africa/Luanda. Lança RangeError se `iso` não for uma data válida. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`formatDateTime: data inválida (${iso})`);
  }
  return dateTimeFormat.format(date);
}

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Luanda',
  year: '2-digit',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function luandaParts(date: Date) {
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    partsFormat.formatToParts(date).find((p) => p.type === type)?.value ?? '';
  return {
    day: `${get('day')}/${get('month')}/${get('year')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * «Hoje, 12:00», «Ontem, 12:00» ou «26/11/26, 12:00», com o dia e a hora de Africa/Luanda.
 * Lança RangeError se `iso` não for uma data válida.
 */
export function formatDayTime(iso: string, now: Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`formatDayTime: data inválida (${iso})`);
  }
  const { day, time } = luandaParts(date);
  // Luanda não tem hora de verão: 24 h antes de agora é sempre ontem.
  if (day === luandaParts(now).day) return `Hoje, ${time}`;
  if (day === luandaParts(new Date(now.getTime() - DAY_MS)).day) return `Ontem, ${time}`;
  return `${day}, ${time}`;
}
