// Ecrã V08b · Rejeitar o pedido (folha do vendedor, antes de aceitar). O motivo é opcional, até
// 280 caracteres, e o comprador vê-o. Uma falha que o pai não trata fica na folha, num alerta.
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

type RejectOrderSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buyerName: string;
  /** Rejeita com o motivo escrito (sem espaços à volta), ou `undefined` sem motivo. */
  onConfirm: (reason: string | undefined) => Promise<void>;
  onCloseAutoFocus?: (event: Event) => void;
};

export function RejectOrderSheet({
  open,
  onOpenChange,
  buyerName,
  onConfirm,
  onCloseAutoFocus,
}: RejectOrderSheetProps) {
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
          <SheetTitle>Rejeitar o pedido?</SheetTitle>
          <SheetClose />
        </SheetHeader>
        <SheetDescription>
          {buyerName} recebe um aviso e o stock volta para a loja.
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
            placeholder="Ex.: hoje já não temos bolo de chocolate."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className={hintClass}>
            {buyerName} vê este motivo no pedido. Até 280 caracteres.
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
            Rejeitar pedido
          </Button>
          <SheetClose asChild>
            <Button variant="secondary" className="w-full">
              Voltar ao pedido
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
