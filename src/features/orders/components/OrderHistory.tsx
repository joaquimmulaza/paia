// Ecrãs: Histórico do pedido (s-history), dos eventos do pedido, do mais recente para o mais
// antigo, com a data em «Hoje, 09:40» (Africa/Luanda).
import { useId } from 'react';
import { formatDayTime } from '@/lib/format';
import { historyLine } from '../order-text';
import type { OrderEvent } from '../types';

type OrderHistoryProps = {
  /** Como vêm da base: do mais antigo para o mais recente. */
  events: OrderEvent[];
  now: Date;
  /** A frase de cada evento; por omissão, a do comprador. Um `null` esconde o evento. */
  line?: (event: OrderEvent) => string | null;
};

export function OrderHistory({ events, now, line = historyLine }: OrderHistoryProps) {
  const id = useId();
  const lines = [...events]
    .reverse()
    .map((e, i) => ({ key: `${e.createdAt}-${i}`, at: e.createdAt, text: line(e) }))
    .filter((l): l is { key: string; at: string; text: string } => l.text !== null);
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h2 id={id} className="m-0 font-display text-label font-bold tracking-[0.08em] uppercase">
        Histórico
      </h2>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {lines.map((l) => (
          <li
            key={l.key}
            className="grid grid-cols-[12px_minmax(0,1fr)] gap-2.5 font-body text-[14px] leading-5 before:mt-[5px] before:size-2.5 before:rounded-full before:bg-ink before:content-['']"
          >
            <span>
              {formatDayTime(l.at, now)} · {l.text}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
