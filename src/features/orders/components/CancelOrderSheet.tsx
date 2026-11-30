// Ecrã C11c · Cancelar o pedido (folha do comprador). O motivo é opcional, até 280 caracteres,
// e o vendedor vê-o. Uma falha que o pai não trata fica na folha, num alerta.
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { LIMITS } from '@/features/cart/delivery';
import { controlClass, fieldClass, hintClass } from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { cn } from '@/lib/utils';

type CancelOrderSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeName: string;
  /** Cancela com o motivo escrito (sem espaços à volta), ou `undefined` sem motivo. */
  onConfirm: (reason: string | undefined) => Promise<void>;
  onCloseAutoFocus?: (event: Event) => void;
};

export function CancelOrderSheet({
  open,
  onOpenChange,
  storeName,
  onConfirm,
  onCloseAutoFocus,
}: CancelOrderSheetProps) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setReason('');
      setFailure(null);
    }
    wasOpen.current = open;
  }, [open]);

  async function confirm() {
    if (sending) return;
    setSending(true);
    setFailure(null);
    try {
      await onConfirm(reason.trim() || undefined);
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
          <SheetTitle>Cancelar o pedido?</SheetTitle>
          <SheetClose />
        </SheetHeader>
        <SheetDescription>
          A {storeName} é avisada e os produtos voltam para a loja. Não tens nada a pagar.
        </SheetDescription>
        <div className={fieldClass}>
          <label
            htmlFor={`${id}-reason`}
            className="font-display text-label font-bold text-ink uppercase"
          >
            Porquê?
            <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
              {' '}
              (opcional)
            </span>
          </label>
          <textarea
            id={`${id}-reason`}
            className={cn(controlClass, 'min-h-20 resize-y')}
            maxLength={LIMITS.message}
            placeholder="Ex.: já não preciso."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className={hintClass}>
            Até 280 caracteres. O vendedor vê este motivo.
          </p>
        </div>
        {failure && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 font-body text-body text-ink"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
            <p className="m-0">{failure}</p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          <Button variant="danger" className="w-full" loading={sending} onClick={confirm}>
            Cancelar pedido
          </Button>
          <SheetClose asChild>
            <Button variant="secondary" className="w-full">
              Manter o pedido
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
