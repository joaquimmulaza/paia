// A06b · Cancelar um pedido pela equipa. O motivo (5 a 280) é obrigatório e é o que o comprador
// e o vendedor veem. Uma falha (por exemplo, o pedido mudou entretanto) fica no diálogo, que
// continua aberto.
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { AuthErrorAlert } from '@/features/auth/AuthErrorAlert';
import {
  controlClass,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { labelClass } from './admin-ui';

export type CancelOrderDialogProps = {
  code: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => Promise<void>;
};

export function CancelOrderDialog({ code, onOpenChange, onConfirm }: CancelOrderDialogProps) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (code) {
      setReason('');
      setMissing(false);
      setFailure(null);
    }
  }, [code]);

  async function confirm() {
    if (sending) return;
    setFailure(null);
    if (reason.trim().length < 5) {
      setMissing(true);
      fieldRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await onConfirm(reason);
    } catch (e) {
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  return (
    <AlertDialog
      open={code !== null}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{`Cancelar o pedido #${code ?? ''}?`}</AlertDialogTitle>
        <AlertDialogBody>
          <AlertDialogDescription>
            O comprador e o vendedor são avisados e veem este motivo. O stock volta.
          </AlertDialogDescription>
          <AuthErrorAlert message={failure} />
          <div className={fieldClass}>
            <label htmlFor={`${id}-reason`} className={labelClass}>
              Motivo
            </label>
            <textarea
              ref={fieldRef}
              id={`${id}-reason`}
              className={cn(controlClass, 'min-h-18 resize-y')}
              maxLength={280}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setMissing(false);
              }}
              aria-invalid={missing || undefined}
              aria-describedby={cn(missing && `${id}-error`, `${id}-count`)}
            />
            {missing && (
              <FieldError id={`${id}-error`}>{MESSAGES.supportCancelReasonRequired}</FieldError>
            )}
            <p id={`${id}-count`} className={hintClass}>
              {reason.length} de 280
            </p>
          </div>
          <AlertDialogFooter className="flex-col items-stretch">
            <Button
              variant="danger"
              className="w-full"
              loading={sending}
              onClick={() => void confirm()}
            >
              Cancelar pedido
            </Button>
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" className="w-full" disabled={sending}>
                Voltar
              </Button>
            </AlertDialogPrimitive.Cancel>
          </AlertDialogFooter>
        </AlertDialogBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}
