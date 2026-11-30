// «Quando?» da entrega: o servidor só aceita uma hora entre agora e o fim do dia de hoje em
// Africa/Luanda. Tudo aqui é calculado em Luanda, seja qual for o fuso do telemóvel: só se usam
// os métodos UTC do Date, com o desvio fixo de Luanda (UTC+1 todo o ano, sem hora de verão).

export type TimeOption = {
  /** O instante em `toISOString()`, ou `null` para «O mais cedo possível». */
  value: string | null;
  label: string;
};

const MINUTE = 60_000;
const LUANDA_OFFSET = 60 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const SLOT = 30 * MINUTE;
/** A primeira meia-hora tem de estar a pelo menos 30 min de agora. */
const LEAD = 30 * MINUTE;
const MAX_SLOTS = 6;

export const ASAP_LABEL = 'O mais cedo possível';

/** O instante da meia-noite de hoje em Luanda (em ms desde a época). */
function luandaMidnight(now: Date): number {
  const local = now.getTime() + LUANDA_OFFSET;
  return local - (((local % DAY) + DAY) % DAY) - LUANDA_OFFSET;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** «HH:MM» de um instante, em Luanda. */
function luandaClock(ms: number): string {
  const d = new Date(ms + LUANDA_OFFSET);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/**
 * «O mais cedo possível» e, depois, até 6 meias-horas de hoje em Luanda, a partir da primeira que
 * esteja a 30 min ou mais de `now`, e antes da meia-noite.
 */
export function timeOptions(now: Date): TimeOption[] {
  const options: TimeOption[] = [{ value: null, label: ASAP_LABEL }];
  const midnight = luandaMidnight(now);
  const end = midnight + DAY;
  const earliest = now.getTime() + LEAD;
  let slot = midnight + Math.ceil((earliest - midnight) / SLOT) * SLOT;
  while (slot < end && options.length <= MAX_SLOTS) {
    options.push({ value: new Date(slot).toISOString(), label: `Hoje, ${luandaClock(slot)}` });
    slot += SLOT;
  }
  return options;
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** «HH:MM» de hoje em Luanda, em `toISOString()`; `null` se for inválida ou não for depois de `now`. */
export function customTimeToIso(hhmm: string, now: Date): string | null {
  const match = HHMM_RE.exec(hhmm);
  if (!match) return null;
  const at = luandaMidnight(now) + (Number(match[1]) * 60 + Number(match[2])) * MINUTE;
  return at > now.getTime() ? new Date(at).toISOString() : null;
}

/** Verdadeiro se a hora pedida já chegou ou passou. «O mais cedo possível» (`null`) nunca passa. */
export function isPast(iso: string | null, now: Date): boolean {
  if (iso === null) return false;
  return new Date(iso).getTime() <= now.getTime();
}
