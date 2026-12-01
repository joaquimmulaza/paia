// A06c · Ver os contactos de uma pessoa. O motivo (5 a 280) é obrigatório e fica registado com
// o nome de quem vê e a hora. Uma falha fica no diálogo, que continua aberto.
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

export type ContactsDialogProps = {
  name: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => Promise<void>;
};

export function ContactsDialog({ name, onOpenChange, onConfirm }: ContactsDialogProps) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (name) {
      setReason('');
      setMissing(false);
      setFailure(null);
    }
  }, [name]);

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
      open={name !== null}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{`Ver os contactos de ${name ?? ''}?`}</AlertDialogTitle>
        <AlertDialogBody>
          <AlertDialogDescription>
            São dados pessoais. Escreve porque precisas deles: o motivo fica registado com o teu
            nome e a hora.
          </AlertDialogDescription>
          <AuthErrorAlert message={failure} />
          <div className={fieldClass}>
            <label htmlFor={`${id}-reason`} className={labelClass}>
              Motivo
            </label>
            <textarea
              ref={fieldRef}
              id={`${id}-reason`}
              className={cn(controlClass, 'min-h-16 resize-y')}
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
              <FieldError id={`${id}-error`}>{MESSAGES.supportReasonRequired}</FieldError>
            )}
            <p id={`${id}-count`} className={hintClass}>
              {reason.length} de 280
            </p>
          </div>
          <AlertDialogFooter className="flex-col items-stretch">
            <Button className="w-full" loading={sending} onClick={() => void confirm()}>
              Ver contactos
            </Button>
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" className="w-full" disabled={sending}>
                Cancelar
              </Button>
            </AlertDialogPrimitive.Cancel>
          </AlertDialogFooter>
        </AlertDialogBody>
      </AlertDialogContent>
    </AlertDialog>
  );
}
