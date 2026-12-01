// Folha «Denunciar» (R01, R02): uma só para todos os alvos. O motivo é obrigatório; a descrição
// é obrigatória em «Outro» e opcional nos outros, até 500 caracteres. Uma recusa do servidor
// fica num alerta dentro da folha; o envio feliz fecha-a e mostra o aviso (o pai trata).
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
import {
  controlClass,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { createReport } from './api';
import { REPORT_REASONS } from './reasons';
import type { ReportAudience, ReportKind, ReportReason } from './types';

export const DESCRIPTION_MAX = 500;
const labelClass = 'font-display text-label font-bold text-ink uppercase';

/** Quem fica a saber da denúncia, por alvo (R01, C12b, V09d). */
const NOTE: Record<ReportAudience, string> = {
  product: 'A loja não sabe quem denunciou.',
  store: 'A loja não sabe quem denunciou.',
  review: 'Quem escreveu a avaliação não sabe quem denunciou.',
  order_buyer: 'A denúncia vai para a equipa do PAIÁ; o pedido continua como está.',
  order_seller: 'A denúncia vai para a equipa do PAIÁ; o pedido continua como está.',
};

export type ReportSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audience: ReportAudience;
  kind: ReportKind;
  id: string;
  /** O título da folha (o mesmo texto do botão que a abre). */
  title: string;
  /** O que se denuncia, para a pessoa confirmar («Fatia de bolo · Doces da Ana»). */
  target: string;
  onSent: () => void;
};

export function ReportSheet({
  open,
  onOpenChange,
  audience,
  kind,
  id,
  title,
  target,
  onSent,
}: ReportSheetProps) {
  const uid = useId();
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [text, setText] = useState('');
  const [missing, setMissing] = useState<'reason' | 'description' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const isOther = reason === 'other';

  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setReason('');
      setText('');
      setMissing(null);
      setFailure(null);
    }
    wasOpen.current = open;
  }, [open]);

  async function send() {
    if (sending) return;
    setFailure(null);
    if (!reason) {
      setMissing('reason');
      groupRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
      return;
    }
    if (isOther && !text.trim()) {
      setMissing('description');
      textRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await createReport({ kind, id, reason, description: text.trim() || null });
      onSent();
    } catch (e) {
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  const descError = missing === 'description';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetClose />
        </SheetHeader>
        <SheetDescription>
          {target}. {NOTE[audience]}
        </SheetDescription>
        {failure && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 font-body text-body text-ink"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
            <p className="m-0">{failure}</p>
          </div>
        )}
        <div ref={groupRef} className="flex flex-col gap-2">
          <p id={`${uid}-legend`} className={`${labelClass} m-0`}>
            Motivo
          </p>
          <RadioGroup
            aria-labelledby={`${uid}-legend`}
            aria-describedby={missing === 'reason' ? `${uid}-reason-error` : undefined}
            aria-invalid={missing === 'reason' || undefined}
            value={reason}
            onValueChange={(v) => {
              setReason(v as ReportReason);
              setMissing(null);
            }}
          >
            {REPORT_REASONS[audience].map((r) => (
              <RadioGroupItem key={r.code} variant="card" value={r.code} title={r.label} />
            ))}
          </RadioGroup>
          {missing === 'reason' && (
            <FieldError id={`${uid}-reason-error`}>{MESSAGES.invalidReason}</FieldError>
          )}
        </div>
        <div className={fieldClass}>
          <label htmlFor={`${uid}-text`} className={labelClass}>
            Conta o que aconteceu
            {!isOther && (
              <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
                {' '}
                (opcional)
              </span>
            )}
          </label>
          <textarea
            ref={textRef}
            id={`${uid}-text`}
            className={cn(controlClass, 'min-h-20 resize-y')}
            maxLength={DESCRIPTION_MAX}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (descError) setMissing(null);
            }}
            aria-invalid={descError || undefined}
            aria-describedby={cn(descError && `${uid}-text-error`, `${uid}-count`, `${uid}-hint`)}
          />
          {descError && (
            <FieldError id={`${uid}-text-error`}>{MESSAGES.descriptionRequired}</FieldError>
          )}
          <p id={`${uid}-count`} className={hintClass}>
            {text.length} de {DESCRIPTION_MAX}
          </p>
          <p id={`${uid}-hint`} className={hintClass}>
            Até 500 caracteres. Só a equipa do PAIÁ lê a denúncia.
          </p>
        </div>
        <Button className="w-full" loading={sending} onClick={send}>
          {sending ? 'A enviar…' : 'Enviar denúncia'}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
