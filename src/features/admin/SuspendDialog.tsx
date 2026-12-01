// A02b · Suspender ou reativar uma loja. Suspender pede o motivo (lista) e a nota para o dono
// (obrigatória em «Outro»); reativar só confirma (nota opcional). A decisão leva o estado que a
// administração viu: se mudou entretanto, o aviso fica no diálogo e a lista é relida.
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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
import { SUSPENSION_REASONS } from './moderation-labels';
import type { AdminStore, SuspensionReason } from './moderation-types';

type Props = {
  store: AdminStore | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: { reason?: SuspensionReason; note: string }) => Promise<void>;
};

export function SuspendDialog({ store, onOpenChange, onConfirm }: Props) {
  const id = useId();
  const suspending = store?.status === 'approved';
  const [reason, setReason] = useState<SuspensionReason | ''>('');
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState<'reason' | 'note' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const reasonsRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (store) {
      setReason('');
      setNote('');
      setMissing(null);
      setFailure(null);
    }
  }, [store]);

  async function confirm() {
    if (sending) return;
    setFailure(null);
    if (suspending && !reason) {
      setMissing('reason');
      reasonsRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
      return;
    }
    if (suspending && reason === 'other' && !note.trim()) {
      setMissing('note');
      noteRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await onConfirm(suspending ? { reason: reason as SuspensionReason, note } : { note });
    } catch (e) {
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  const name = store?.name ?? '';
  return (
    <AlertDialog
      open={store !== null}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>
          {suspending ? `Suspender ${name}?` : `Reativar ${name}?`}
        </AlertDialogTitle>
        <AlertDialogBody>
          <AlertDialogDescription>
            {suspending
              ? 'A loja deixa de aparecer e não recebe pedidos novos. Os pedidos em curso continuam. O dono recebe a notificação com o motivo e a nota.'
              : 'A loja volta a aparecer e a receber pedidos. O dono recebe «A tua loja foi reativada.»'}
          </AlertDialogDescription>
          {suspending && (
            <div ref={reasonsRef} className="flex flex-col gap-2">
              <p id={`${id}-reason`} className={cn(labelClass, 'm-0')}>
                Motivo
              </p>
              <RadioGroup
                aria-labelledby={`${id}-reason`}
                aria-invalid={missing === 'reason' || undefined}
                value={reason}
                onValueChange={(v) => {
                  setReason(v as SuspensionReason);
                  setMissing(null);
                }}
              >
                {SUSPENSION_REASONS.map((r) => (
                  <RadioGroupItem key={r.code} variant="card" value={r.code} title={r.label} />
                ))}
              </RadioGroup>
              {missing === 'reason' && <FieldError>{MESSAGES.suspensionReasonRequired}</FieldError>}
            </div>
          )}
          <div className={fieldClass}>
            <label htmlFor={`${id}-note`} className={labelClass}>
              {suspending ? 'Nota para o dono' : 'Nota'}
              {!(suspending && reason === 'other') && (
                <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
                  {' '}
                  (opcional)
                </span>
              )}
            </label>
            <textarea
              ref={noteRef}
              id={`${id}-note`}
              className={cn(controlClass, 'min-h-20 resize-y')}
              maxLength={500}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (missing === 'note') setMissing(null);
              }}
              aria-invalid={missing === 'note' || undefined}
              aria-describedby={`${id}-count`}
            />
            {missing === 'note' && <FieldError>{MESSAGES.moderationReasonRequired}</FieldError>}
            <p id={`${id}-count`} className={hintClass}>
              {note.length} de 500
            </p>
          </div>
          <AuthErrorAlert message={failure} />
          <AlertDialogFooter className="flex-col items-stretch">
            <Button
              variant={suspending ? 'danger' : 'primary'}
              className="w-full"
              loading={sending}
              onClick={() => void confirm()}
            >
              {suspending ? 'Suspender loja' : 'Reativar loja'}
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
