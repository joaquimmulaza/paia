// Design system: Proposta de local (p-offer). `counter`: a proposta da outra parte, à espera de
// resposta (brand-tint, sombra); `agreed`: o local combinado (surface, etiqueta «Combinado»);
// `waiting`: a proposta de quem vê, à espera da outra parte (surface, sem sombra).
import { useId, type ReactNode } from 'react';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { cn } from '@/lib/utils';

type LocationOfferProps = {
  variant: 'counter' | 'agreed' | 'waiting';
  /** O h2 da secção, que lhe dá o nome («Proposta do vendedor», «Local combinado»…). */
  title: string;
  /** Um ícone decorativo à direita do título (`counter`). */
  icon?: ReactNode;
  /** O local e a hora (p-offer__place). */
  place: string;
  /** As linhas por baixo (p-offer__by), o aviso da hora passada e as ações (p-offer__actions). */
  children?: ReactNode;
};

export function LocationOffer({ variant, title, icon, place, children }: LocationOfferProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex flex-col gap-3 rounded-lg border-2 border-ink p-4 text-ink',
        variant === 'counter' && 'bg-brand-tint shadow-hard',
        variant === 'agreed' && 'bg-surface shadow-hard',
        variant === 'waiting' && 'bg-surface',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="m-0 font-display text-label font-bold tracking-[0.08em] uppercase">
          {title}
        </h2>
        {variant === 'agreed' ? <span className={tagClass.done}>Combinado</span> : icon}
      </div>
      <p className="m-0 font-display text-title font-bold wrap-break-word">{place}</p>
      {children}
    </section>
  );
}

/** p-offer__by: uma linha por baixo do local (em ink-muted, ou em ink para a mensagem). */
export function OfferLine({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <p
      className={cn(
        'm-0 font-body text-caption font-medium wrap-break-word',
        strong ? 'text-ink' : 'text-ink-muted',
      )}
    >
      {children}
    </p>
  );
}

/** p-offer__actions: os botões lado a lado, que descem para a linha seguinte a 375 px. */
export function OfferActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-3 [&>*]:flex-[1_1_140px]">{children}</div>;
}
