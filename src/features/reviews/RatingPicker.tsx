// A nota do K05: cinco botões de 56 px, «N de 5», com o escolhido marcado (aria-pressed). O
// resumo («4 de 5 · Bom») fica numa região de estado; os extremos têm as legendas do K05.
import { forwardRef } from 'react';
import { cn, focusRing } from '@/lib/utils';
import { RATING_LABELS, ratingText } from './text';

type RatingPickerProps = {
  value: number | null;
  onChange: (rating: number) => void;
  /** O id do erro do campo, quando há. */
  errorId?: string;
};

export const RatingPicker = forwardRef<HTMLFieldSetElement, RatingPickerProps>(
  function RatingPicker({ value, onChange, errorId }, ref) {
    return (
      <fieldset
        ref={ref}
        aria-describedby={errorId}
        className="m-0 flex flex-col gap-2.5 border-0 p-0"
      >
        <legend className="mb-2.5 p-0 font-display text-label font-bold text-ink uppercase">
          A tua nota
        </legend>
        <div className="flex justify-between gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value === n}
              aria-label={`${n} de 5`}
              onClick={() => onChange(n)}
              className={cn(
                'flex size-14 cursor-pointer items-center justify-center rounded-md border-2 border-ink bg-surface font-display text-body font-bold text-ink',
                'touch-manipulation [-webkit-tap-highlight-color:transparent] aria-pressed:bg-brand',
                focusRing,
              )}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="font-body text-small font-medium text-ink-muted">
            {RATING_LABELS[0]}
          </span>
          <strong role="status" className="font-body text-caption font-bold text-ink">
            {value ? ratingText(value) : ''}
          </strong>
          <span className="font-body text-small font-medium text-ink-muted">
            {RATING_LABELS[4]}
          </span>
        </div>
      </fieldset>
    );
  },
);
