// Ecrã V09b · Cancelar na entrega (folha do vendedor, depois de aceitar). O motivo é
// obrigatório (o comprador não apareceu ou desistiu); os detalhes são opcionais, até 280.
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { LIMITS } from '@/features/cart/delivery';
import type { SellerCancelReason } from '@/features/orders/types';
import { controlClass, FieldError, fieldClass } from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { cancelReasons } from '../seller-order-text';

type SellerCancelSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buyerName: string;
  onConfirm: (reasonCode: SellerCancelReason, reasonText: string | undefined) => Promise<void>;
  onCloseAutoFocus?: (event: Event) => void;
};

const labelClass = 'font-display text-label font-bold text-ink uppercase';

export function SellerCancelSheet({
  open,
  onOpenChange,
  buyerName,
  onConfirm,
  onCloseAutoFocus,
}: SellerCancelSheetProps) {
  const id = useId();
  const [code, setCode] = useState<SellerCancelReason | ''>('');
  const [text, setText] = useState('');
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);

  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setCode('');
      setText('');
      setMissing(false);
      setFailure(null);
    }
    wasOpen.current = open;
  }, [open]);

  async function confirm() {
    if (sending) return;
    setFailure(null);
    if (!code) {
      setMissing(true);
      groupRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
      return;
    }
    setSending(true);
    try {
      await onConfirm(code, text.trim() || undefined);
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
          Usa isto só quando a entrega não aconteceu por causa do comprador. {buyerName} recebe um
          aviso e o stock volta para a loja.
        </SheetDescription>
        <div className="flex flex-col gap-2">
          <p id={`${id}-legend`} className={`${labelClass} m-0`}>
            O que aconteceu?
          </p>
          <RadioGroup
            ref={groupRef}
            aria-labelledby={`${id}-legend`}
            aria-describedby={missing ? `${id}-error` : undefined}
            aria-invalid={missing || undefined}
            value={code}
            onValueChange={(v) => {
              setCode(v as SellerCancelReason);
              setMissing(false);
            }}
          >
            {cancelReasons(buyerName).map((r) => (
              <RadioGroupItem
                key={r.value}
                variant="card"
                value={r.value}
                title={r.title}
                description={r.description}
              />
            ))}
          </RadioGroup>
          {missing && <FieldError id={`${id}-error`}>{MESSAGES.reasonRequired}</FieldError>}
        </div>
        <div className={fieldClass}>
          <label htmlFor={`${id}-text`} className={labelClass}>
            Mais detalhes
            <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
              {' '}
              (opcional)
            </span>
          </label>
          <input
            id={`${id}-text`}
            className={controlClass}
            maxLength={LIMITS.message}
            placeholder="Ex.: esperei 15 minutos."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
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
              Voltar ao pedido
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
