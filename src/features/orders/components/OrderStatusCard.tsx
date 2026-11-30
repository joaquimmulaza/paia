// Design system: Estado do pedido (p-order). Em curso, o cartão ink com a palavra em brand e os
// passos (p-order--live); rejeitado ou cancelado, o cartão surface com a palavra em danger, a
// etiqueta e o motivo (p-order--closed, p-reason).
import { useId, type ReactNode, type Ref } from 'react';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { cn } from '@/lib/utils';
import type { OrderTagVariant } from '../labels';

type OrderStatusCardProps = {
  /** O nome da loja (comprador) ou do comprador (vendedor), por cima da palavra. */
  kicker: string;
  /** A palavra do estado («Aceite», «Rejeitado»…): é o h2 e o nome da secção. */
  word: string;
  text: string;
  /** Cartão fechado (rejeitado ou cancelado). */
  closed?: boolean;
  /** A etiqueta do cartão fechado. */
  tag?: { label: string; variant: OrderTagVariant };
  /** O motivo do cartão fechado (p-reason). */
  reason?: string | null;
  /** Para a página levar o foco ao estado depois de uma ação ou quando o pedido muda. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** Os passos (`OrderSteps`), no cartão em curso. */
  children?: ReactNode;
};

export function OrderStatusCard({
  kicker,
  word,
  text,
  closed = false,
  tag,
  reason,
  headingRef,
  children,
}: OrderStatusCardProps) {
  const id = useId();
  const kickerEl = (
    <p
      className={cn(
        'm-0 font-display text-label font-bold tracking-[0.08em] uppercase wrap-break-word',
        closed ? 'text-ink-muted' : 'text-on-ink-muted',
      )}
    >
      {kicker}
    </p>
  );
  return (
    <section
      aria-labelledby={id}
      data-surface={closed ? undefined : 'ink'}
      className={cn(
        'flex flex-col gap-3.5 rounded-lg border-2 border-ink p-4.5',
        closed ? 'bg-surface text-ink shadow-hard' : 'bg-ink text-on-ink shadow-hard-brand',
      )}
    >
      {closed && tag ? (
        <div className="flex items-start justify-between gap-3">
          {kickerEl}
          <span className={cn(tagClass[tag.variant], 'shrink-0')}>{tag.label}</span>
        </div>
      ) : (
        kickerEl
      )}
      <h2
        id={id}
        ref={headingRef}
        // Focável só por código, sem anel: o foco serve para o leitor de ecrã ler o estado novo.
        tabIndex={-1}
        className={cn(
          'm-0 font-display text-[32px] leading-[34px] font-bold tracking-[-0.02em] uppercase outline-none wrap-break-word',
          closed ? 'text-danger' : 'text-brand',
        )}
      >
        {word}
      </h2>
      <p className="m-0 font-body text-body">{text}</p>
      {closed && reason && (
        <p className="m-0 rounded-md border-2 border-danger bg-danger-tint px-3 py-2.5 font-body text-body text-ink wrap-break-word">
          <strong>Motivo:</strong> {reason}
        </p>
      )}
      {children}
    </section>
  );
}
