// Ecrãs: Contacto da outra parte (s-contact), no C11 e no V09. Só se mostra nos estados com
// contacto (`accepted`, `ready_for_handover`, `delivered`); a ligação abre o telefone (tel:).
import { Phone } from 'lucide-react';
import { useId } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn, focusRing } from '@/lib/utils';

type ContactCardProps = {
  /** O h2 da secção («Contacto do vendedor», «Contacto do comprador»). */
  title: string;
  name: string;
  phone: string;
  /** A frase por baixo («Partilhado porque o pedido foi aceite. Só serve para este pedido.»). */
  note: string;
};

/** «923 456 789» para um número de 9 algarismos; o resto fica como vem. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return /^9\d{8}$/.test(digits) ? digits.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : phone;
}

export function ContactCard({ title, name, phone, note }: ContactCardProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h2 id={id} className="m-0 font-display text-label font-bold tracking-[0.08em] uppercase">
        {title}
      </h2>
      <a
        href={`tel:${phone.replace(/[^\d+]/g, '')}`}
        className={cn(
          'flex items-center gap-3 rounded-md border-2 border-ink bg-surface px-3.5 py-3 text-ink no-underline',
          'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
          focusRing,
        )}
      >
        <Phone aria-hidden="true" className="size-6 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="font-body text-body font-bold wrap-break-word">{name}</strong>
          <span className="font-body text-caption font-medium text-ink-muted">
            {formatPhone(phone)}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'pointer-events-none',
          )}
        >
          Ligar
        </span>
      </a>
      <p className="m-0 font-body text-small font-medium text-ink-muted">{note}</p>
    </section>
  );
}
