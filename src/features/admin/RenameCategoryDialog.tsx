// A05r · Mudar o nome de uma categoria. O nome atual vem preenchido; vazio ou repetido dá o
// erro junto ao campo e o diálogo continua aberto. O slug (o endereço) não muda.
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  controlClass,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { labelClass } from './admin-ui';
import type { AdminCategory } from './categories-types';

export type RenameCategoryDialogProps = {
  category: AdminCategory | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => Promise<void>;
};

export function RenameCategoryDialog({
  category,
  onOpenChange,
  onConfirm,
}: RenameCategoryDialogProps) {
  const id = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (category) {
      setName(category.name);
      setError(null);
    }
  }, [category]);

  async function confirm() {
    if (sending) return;
    if (!name.trim()) {
      setError(MESSAGES.categoryNameRequired);
      fieldRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await onConfirm(name);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : MESSAGES.generic);
      fieldRef.current?.focus();
    } finally {
      setSending(false);
    }
  }

  return (
    <AlertDialog
      open={category !== null}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next);
      }}
    >
      <AlertDialogContent aria-describedby={undefined}>
        <AlertDialogTitle>{`Mudar o nome de ${category?.name ?? ''}`}</AlertDialogTitle>
        <AlertDialogBody>
          <div className={fieldClass}>
            <label htmlFor={`${id}-name`} className={labelClass}>
              Nome
            </label>
            <input
              ref={fieldRef}
              id={`${id}-name`}
              className={controlClass}
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={cn(error && `${id}-error`, `${id}-hint`)}
            />
            {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
            <p id={`${id}-hint`} className={hintClass}>
              {`${name.length} de 40 · O endereço da categoria não muda.`}
            </p>
          </div>
          <AlertDialogFooter className="flex-col items-stretch">
            <Button className="w-full" loading={sending} onClick={() => void confirm()}>
              Guardar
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
