// Ecrãs C07 e C07b: a linha do carrinho (s-line), com a quantidade (s-qty) e os estados de um
// produto que mudou: indisponível, esgotado ou acima do stock.
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/features/seller/components/form-ui';
import { ProductPhoto } from '@/features/catalog/components/ProductPhoto';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { formatKz } from '@/lib/format';
import { cn, focusRing } from '@/lib/utils';
import { lineProblem, lineTotal } from '../cart-lines';
import { onlyLeft } from '../texts';
import type { CartLine as Line } from '../types';

type CartLineProps = {
  line: Line;
  /** Uma mudança desta linha está a caminho: os botões ficam parados. */
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
};

const stepper = cn(
  'flex h-10 w-11 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-ink',
  'touch-manipulation [-webkit-tap-highlight-color:transparent] active:not-disabled:bg-brand-tint',
  'disabled:cursor-not-allowed disabled:text-line-muted',
  focusRing,
);

export function CartLine({ line, busy, onQuantity, onRemove }: CartLineProps) {
  const problem = lineProblem(line);
  const stock = line.stock ?? 0;
  const off = problem === 'unavailable' || problem === 'soldout';

  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 border-t border-line-muted py-3 first:border-t-0 first:pt-0">
      <span
        aria-hidden="true"
        className={cn(
          'size-16 overflow-hidden rounded-md border-2 border-ink',
          off && 'opacity-60',
        )}
      >
        <ProductPhoto path={off ? null : line.mainImagePath} alt="" className="[&>svg]:size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <p
            className={cn(
              'm-0 font-body text-[15px] leading-[22px] font-bold wrap-break-word',
              off && 'text-ink-muted',
            )}
          >
            {line.productName}
          </p>
          {problem === 'unavailable' && (
            <span className={cn(tagClass.neutral, 'shrink-0')}>Indisponível</span>
          )}
          {problem === 'soldout' && (
            <span className={cn(tagClass.soldout, 'shrink-0')}>Esgotado</span>
          )}
          {!off && (
            <span className="shrink-0 font-display text-base font-bold whitespace-nowrap">
              {formatKz(lineTotal(line))}
            </span>
          )}
        </div>

        {off && (
          <>
            <FieldError>
              {problem === 'unavailable' ? 'Já não está à venda.' : 'Esgotou entretanto.'}
            </FieldError>
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              disabled={busy}
              aria-label={`Remover ${line.productName}`}
              onClick={onRemove}
            >
              Remover
            </Button>
          </>
        )}

        {problem === 'over' && (
          <>
            <FieldError>{`${onlyLeft(stock)} Tinhas ${line.quantity}.`}</FieldError>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onQuantity(stock)}
              >
                Ficar com {stock}
              </Button>
              <Button
                variant="link"
                size="sm"
                className="text-ink-muted no-underline"
                disabled={busy}
                aria-label={`Remover ${line.productName}`}
                onClick={onRemove}
              >
                Remover
              </Button>
            </div>
          </>
        )}

        {problem === null && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label={`Quantidade de ${line.productName}`}
                className="inline-flex items-center rounded-md border-2 border-ink bg-surface"
              >
                <button
                  type="button"
                  aria-label="Diminuir"
                  disabled={busy || line.quantity <= 1}
                  onClick={() => onQuantity(line.quantity - 1)}
                  className={stepper}
                >
                  <Minus aria-hidden="true" className="size-4.5" />
                </button>
                <output className="min-w-7 text-center font-display text-base font-bold">
                  {line.quantity}
                </output>
                <button
                  type="button"
                  aria-label="Aumentar"
                  aria-describedby={line.quantity >= stock ? `${line.productId}-max` : undefined}
                  disabled={busy || line.quantity >= stock || line.quantity >= 99}
                  onClick={() => onQuantity(line.quantity + 1)}
                  className={stepper}
                >
                  <Plus aria-hidden="true" className="size-4.5" />
                </button>
              </div>
              <Button
                variant="link"
                size="sm"
                className="text-ink-muted no-underline"
                disabled={busy}
                aria-label={`Remover ${line.productName}`}
                onClick={onRemove}
              >
                Remover
              </Button>
            </div>
            {line.quantity >= stock ? (
              <p
                id={`${line.productId}-max`}
                className="m-0 font-body text-small font-medium text-ink-muted"
              >
                {onlyLeft(stock)}
              </p>
            ) : (
              line.quantity > 1 && (
                <p className="m-0 font-body text-small font-medium text-ink-muted">
                  {formatKz(line.unitPriceKz ?? 0)} cada
                </p>
              )
            )}
          </>
        )}
      </div>
    </li>
  );
}
