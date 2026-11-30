// Ecrã C11b · Propor outro local (folha). Serve o comprador («Propor outro local») e o vendedor
// («Mudar o local», Task 10): a modalidade, o local, «Quando?» e a mensagem, validados antes de
// enviar como no C08. Uma falha que o pai não trata fica na folha, num alerta.
import { CircleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { DeliveryFields, type ModeOption } from '@/features/cart/components/DeliveryFields';
import {
  toProposalInput,
  validateDraft,
  type DeliveryDraft,
  type DeliveryErrors,
} from '@/features/cart/delivery';
import { MESSAGES } from '@/lib/errors';
import { useNow } from '@/lib/use-now';
import type { ProposalInput } from '../types';

export type ProposeLocationSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** «Propor outro local» (comprador) ou «Mudar o local» (vendedor). */
  title: string;
  /** A frase por baixo do título, com o local atual. */
  description: string;
  /** O rascunho com que a folha abre (por exemplo, o último local de quem propõe). */
  initial: DeliveryDraft;
  /**
   * Envia a proposta. Resolve quando ficou feita (o pai fecha a folha); uma rejeição fica na
   * folha como alerta, com a `message` do erro.
   */
  onSubmit: (proposal: ProposalInput) => Promise<void>;
  /** A frase por baixo do botão (C11b do comprador). */
  footnote?: string;
  /** O título das modalidades («Onde propões?» no vendedor). */
  legend?: string;
  /** As modalidades, com o texto de quem propõe. Por omissão, as do comprador. */
  modes?: ReadonlyArray<ModeOption>;
  /** Para o pai levar o foco a outro sítio quando a folha fecha depois de enviar. */
  onCloseAutoFocus?: (event: Event) => void;
};

export function ProposeLocationSheet({
  open,
  onOpenChange,
  title,
  description,
  initial,
  onSubmit,
  footnote,
  legend,
  modes,
  onCloseAutoFocus,
}: ProposeLocationSheetProps) {
  const now = useNow(30_000);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [focusErrors, setFocusErrors] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  // Cada vez que abre, começa do rascunho inicial.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setDraft(initial);
      setErrors({});
      setFailure(null);
    }
    wasOpen.current = open;
  }, [open, initial]);

  useEffect(() => {
    if (focusErrors === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusErrors]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    const at = new Date();
    const found = validateDraft(draft, at);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) {
      setFocusErrors((n) => n + 1);
      return;
    }
    setSending(true);
    try {
      await onSubmit(toProposalInput(draft, at));
    } catch (e) {
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onCloseAutoFocus={onCloseAutoFocus}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetClose />
        </SheetHeader>
        <SheetDescription>{description}</SheetDescription>
        <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-3.5">
          <DeliveryFields
            withMessage
            value={draft}
            onChange={setDraft}
            errors={errors}
            now={now}
            legend={legend}
            modes={modes}
          />
          {failure && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 font-body text-body text-ink"
            >
              <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
              <p className="m-0">{failure}</p>
            </div>
          )}
          <Button type="submit" className="w-full" loading={sending}>
            {sending ? 'A enviar…' : 'Enviar proposta'}
          </Button>
          {footnote && (
            <p className="-mt-1.5 mb-0 font-body text-small font-medium text-ink-muted">
              {footnote}
            </p>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}
