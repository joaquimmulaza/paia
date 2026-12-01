// A03b · Ocultar ou mostrar um produto ou uma avaliação. Ocultar pede o motivo (até 280: o que
// o dono vê, ou o registo nas avaliações); a nota interna é opcional. Uma falha fica no
// diálogo, que continua aberto.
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

export type HideDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'hide' | 'show';
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: (input: { reason?: string; note: string }) => Promise<void>;
};

export function HideDialog({
  open,
  onOpenChange,
  mode,
  title,
  description,
  confirmLabel,
  onConfirm,
}: HideDialogProps) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const reasonRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setNote('');
      setMissing(false);
      setFailure(null);
    }
  }, [open]);

  async function confirm() {
    if (sending) return;
    setFailure(null);
    if (mode === 'hide' && !reason.trim()) {
      setMissing(true);
      reasonRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await onConfirm(mode === 'hide' ? { reason, note } : { note });
    } catch (e) {
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogBody>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          {mode === 'hide' && (
            <div className={fieldClass}>
              <label htmlFor={`${id}-reason`} className={labelClass}>
                Motivo
              </label>
              <input
                ref={reasonRef}
                id={`${id}-reason`}
                className={controlClass}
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
                <FieldError id={`${id}-error`}>{MESSAGES.moderationReasonRequired}</FieldError>
              )}
              <p id={`${id}-count`} className={hintClass}>
                {reason.length} de 280
              </p>
            </div>
          )}
          <div className={fieldClass}>
            <label htmlFor={`${id}-note`} className={labelClass}>
              Nota interna
              <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
                {' '}
                (opcional)
              </span>
            </label>
            <textarea
              id={`${id}-note`}
              className={cn(controlClass, 'min-h-16 resize-y')}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <AuthErrorAlert message={failure} />
          <AlertDialogFooter className="flex-col items-stretch">
            <Button
              variant={mode === 'hide' ? 'danger' : 'primary'}
              className="w-full"
              loading={sending}
              onClick={() => void confirm()}
            >
              {confirmLabel}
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
