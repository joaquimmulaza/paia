// Design system: Passos do pedido (p-steps), dentro do cartão de estado em ink (p-order--live).
// O número de cada passo vem do CSS (`data-step`), para o leitor de ecrã ler só o nome; o passo
// atual tem `aria-current="step"`.
import { Check } from 'lucide-react';
import { currentStep, STEPS } from '../order-text';
import type { OrderStatus } from '../types';
import { cn } from '@/lib/utils';

/** O vendedor vê «Recebido» no primeiro passo (V09); o comprador, «Enviado». */
export function OrderSteps({
  status,
  labels = STEPS,
}: {
  status: OrderStatus;
  labels?: ReadonlyArray<string>;
}) {
  const current = currentStep(status);
  if (current === null) return null;
  // Concluído: os cinco passos feitos, nenhum atual.
  const finished = status === 'completed';
  return (
    <ol aria-label="Passos do pedido" className="m-0 grid list-none grid-cols-5 gap-1 p-0">
      {labels.map((label, i) => {
        const done = finished || i < current;
        const isCurrent = !finished && i === current;
        return (
          <li
            key={label}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1.5 text-center font-body text-small font-medium wrap-break-word',
              done || isCurrent ? 'text-on-ink' : 'text-on-ink-muted',
              isCurrent && 'font-bold',
            )}
          >
            <span
              aria-hidden="true"
              data-step={i + 1}
              className={cn(
                'flex size-8 items-center justify-center rounded-full border-2 font-display text-[14px] leading-none font-bold',
                done && 'border-brand bg-brand text-ink',
                isCurrent && 'border-on-ink bg-on-ink text-ink before:content-[attr(data-step)]',
                !done &&
                  !isCurrent &&
                  'border-dashed border-on-ink-muted text-on-ink-muted before:content-[attr(data-step)]',
              )}
            >
              {done && <Check className="size-4.5" strokeWidth={3} />}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
