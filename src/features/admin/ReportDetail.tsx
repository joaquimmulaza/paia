// A04 e A04b · O detalhe de uma denúncia e a decisão. Nunca mostra quem denunciou. A decisão
// depende do alvo; ocultar pede o motivo para o dono, suspender o motivo da lista (e a nota em
// «Outro»), «Sem ação» a nota interna. Resolver fecha também as abertas do mesmo alvo.
import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  controlClass,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { formatDayTime } from '@/lib/format';
import { RpcError } from '@/lib/rpc';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { boxClass, labelClass, smallClass } from './admin-ui';
import { resolveReport } from './moderation-api';
import {
  DECISIONS,
  KIND_LABEL,
  reasonLabel,
  resolutionLabel,
  SUSPENSION_REASONS,
} from './moderation-labels';
import { invalidateModeration, useReport } from './moderation-queries';
import type {
  ReportDetail as Detail,
  ReportResolution,
  SuspensionReason,
} from './moderation-types';

type Props = {
  reportId: string;
  onResolved: (id: string) => void;
  focusTitle: boolean;
  onTitleFocused: () => void;
};

export function ReportDetail({ reportId, onResolved, focusTitle, onTitleFocused }: Props) {
  const report = useReport(reportId);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    if (focusTitle && report.data) {
      titleRef.current?.focus();
      onTitleFocused();
    }
  }, [focusTitle, report.data, onTitleFocused]);

  const r = report.data;
  if (!r) {
    return (
      <section aria-label="Detalhe da denúncia" className={cn(boxClass, 'flex-[2_1_520px] p-4')}>
        {report.isError ? (
          <p className="m-0">
            {report.error instanceof Error ? report.error.message : MESSAGES.generic}
          </p>
        ) : (
          <span role="status" className="sr-only">
            A carregar a denúncia…
          </span>
        )}
      </section>
    );
  }
  const title =
    r.store && r.targetKind !== 'store' && r.targetKind !== 'order_store'
      ? `${r.targetLabel} · ${r.store.name}`
      : r.targetKind === 'order_store' && r.order
        ? `${r.targetLabel} · pedido #${r.order.code}`
        : r.targetLabel;
  return (
    <section aria-labelledby={`${id}-title`} className={cn(boxClass, 'flex-[2_1_520px]')}>
      <div className="flex items-center justify-between gap-2.5 border-b border-ink px-4 py-3">
        <h2
          ref={titleRef}
          id={`${id}-title`}
          tabIndex={-1}
          className="m-0 font-display text-[18px] leading-[22px] font-bold outline-none"
        >
          {title}
        </h2>
        <span
          className={cn(
            'rounded-sm border-2 border-ink px-2 py-0.5 font-display text-tag font-bold uppercase',
            r.status === 'open' ? 'bg-warning-tint' : 'bg-success-tint',
          )}
        >
          {r.status === 'open' ? 'Aberta' : 'Resolvida'}
        </span>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <Facts r={r} />
        {r.status === 'open' ? (
          <DecisionForm r={r} onResolved={onResolved} />
        ) : (
          <p className={cn(smallClass, 'm-0')}>
            Uma denúncia resolvida não se reabre. Para mudar o estado do alvo, usa «Lojas» ou
            «Produtos».
          </p>
        )}
      </div>
    </section>
  );
}

function Facts({ r }: { r: Detail }) {
  const now = useNow(60_000);
  const rows: [string, string][] = [];
  if (r.review) {
    rows.push([
      'Avaliação',
      `${r.review.rating} de 5${r.review.comment ? ` · «${r.review.comment}»` : ''}`,
    ]);
  }
  rows.push(['Sobre', KIND_LABEL[r.targetKind]]);
  rows.push(['Motivo', reasonLabel(r.targetKind, r.reason)]);
  rows.push(['Descrição', r.description ?? '—']);
  if (r.order) rows.push(['Pedido', `#${r.order.code}`]);
  rows.push(['Recebida', formatDayTime(r.createdAt, now)]);
  if (r.status === 'open') {
    rows.push([
      'Outras denúncias',
      r.othersOpen === 0
        ? 'Nenhuma outra aberta sobre isto'
        : r.othersOpen === 1
          ? '1 outra aberta sobre isto'
          : `${r.othersOpen} outras abertas sobre isto`,
    ]);
    if (r.contextOpen > 0) {
      const who = r.targetKind === 'user' ? 'esta pessoa' : 'esta loja';
      rows.push([
        'Contexto',
        `Sobre ${who}, noutros pedidos: ${r.contextOpen} ${r.contextOpen === 1 ? 'aberta' : 'abertas'}`,
      ]);
    }
  } else {
    if (r.resolutionCode) rows.push(['Decisão', resolutionLabel(r.targetKind, r.resolutionCode)]);
    rows.push([
      'Por',
      `${r.resolvedByName ?? '—'}${r.resolvedAt ? ` · ${formatDayTime(r.resolvedAt, now)}` : ''}`,
    ]);
    if (r.internalNote) rows.push(['Nota interna', r.internalNote]);
  }
  return (
    <dl className="m-0 grid grid-cols-[140px_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 font-body text-sm leading-5">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-medium text-ink-muted">{k}</dt>
          <dd className="m-0 wrap-break-word whitespace-pre-line">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

type Missing = 'decision' | 'reason' | 'suspension' | 'note' | null;

function DecisionForm({ r, onResolved }: { r: Detail; onResolved: (id: string) => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<ReportResolution | ''>('');
  const [ownerReason, setOwnerReason] = useState('');
  const [suspension, setSuspension] = useState<SuspensionReason | ''>('');
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState<Missing>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const decisionsRef = useRef<HTMLDivElement>(null);
  const suspensionRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const ownerNoteRef = useRef<HTMLTextAreaElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const hiding = decision === 'hidden';
  // Se o alvo já está oculto, «Ocultar» só fecha as denúncias: não há motivo novo para o dono.
  const alreadyHidden = r.productStatus === 'hidden' || r.review?.status === 'hidden';
  const askReason = hiding && !alreadyHidden;
  const suspending = decision === 'suspended';

  function fail(what: Exclude<Missing, null>) {
    setMissing(what);
    if (what === 'decision')
      decisionsRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
    if (what === 'suspension')
      suspensionRef.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
    if (what === 'reason') (suspending ? ownerNoteRef.current : reasonRef.current)?.focus();
    if (what === 'note') noteRef.current?.focus();
  }

  async function resolve() {
    if (sending) return;
    setFailure(null);
    if (!decision) return fail('decision');
    if (askReason && !ownerReason.trim()) return fail('reason');
    if (suspending && !suspension) return fail('suspension');
    if (suspending && suspension === 'other' && !ownerReason.trim()) return fail('reason');
    if (decision === 'no_action' && !note.trim()) return fail('note');
    setSending(true);
    try {
      const n = await resolveReport({
        id: r.id,
        resolution: decision,
        ownerReason: askReason || suspending ? ownerReason : undefined,
        suspensionReason: suspending ? (suspension as SuspensionReason) : undefined,
        internalNote: note,
      });
      toast.success(n === 1 ? 'Resolvemos 1 denúncia.' : `Resolvemos ${n} denúncias.`);
      await invalidateModeration(queryClient);
      onResolved(r.id);
    } catch (e) {
      if (e instanceof RpcError && e.code === 'ALREADY_DECIDED') {
        toast.error(e.message);
        await invalidateModeration(queryClient);
        return;
      }
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div ref={decisionsRef} className="flex flex-col gap-2">
        <p id={`${id}-decision`} className={cn(labelClass, 'm-0')}>
          Decisão
        </p>
        <RadioGroup
          aria-labelledby={`${id}-decision`}
          aria-invalid={missing === 'decision' || undefined}
          aria-describedby={missing === 'decision' ? `${id}-decision-error` : undefined}
          value={decision}
          onValueChange={(v) => {
            setDecision(v as ReportResolution);
            setMissing(null);
          }}
        >
          {DECISIONS[r.targetKind].map((d) => (
            <RadioGroupItem
              key={d.code}
              variant="card"
              value={d.code}
              title={d.label}
              description={d.hint}
            />
          ))}
        </RadioGroup>
        {missing === 'decision' && (
          <FieldError id={`${id}-decision-error`}>{MESSAGES.decisionRequired}</FieldError>
        )}
      </div>

      {hiding && alreadyHidden && (
        <p className={cn(hintClass, 'm-0')}>Já está oculto. Resolver só fecha as denúncias.</p>
      )}

      {askReason && (
        <div className={fieldClass}>
          <label htmlFor={`${id}-reason`} className={labelClass}>
            Motivo para o dono
          </label>
          <input
            ref={reasonRef}
            id={`${id}-reason`}
            className={controlClass}
            maxLength={280}
            value={ownerReason}
            onChange={(e) => setOwnerReason(e.target.value)}
            aria-invalid={missing === 'reason' || undefined}
            aria-describedby={cn(missing === 'reason' && `${id}-reason-error`, `${id}-reason-hint`)}
          />
          {missing === 'reason' && (
            <FieldError id={`${id}-reason-error`}>{MESSAGES.moderationReasonRequired}</FieldError>
          )}
          <p id={`${id}-reason-hint`} className={hintClass}>
            {ownerReason.length} de 280
          </p>
        </div>
      )}

      {suspending && (
        <>
          <div ref={suspensionRef} className="flex flex-col gap-2">
            <p id={`${id}-susp`} className={cn(labelClass, 'm-0')}>
              Motivo
            </p>
            <RadioGroup
              aria-labelledby={`${id}-susp`}
              aria-invalid={missing === 'suspension' || undefined}
              value={suspension}
              onValueChange={(v) => {
                setSuspension(v as SuspensionReason);
                setMissing(null);
              }}
            >
              {SUSPENSION_REASONS.map((s) => (
                <RadioGroupItem key={s.code} variant="card" value={s.code} title={s.label} />
              ))}
            </RadioGroup>
            {missing === 'suspension' && (
              <FieldError>{MESSAGES.suspensionReasonRequired}</FieldError>
            )}
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${id}-owner-note`} className={labelClass}>
              Nota para o dono
              {suspension !== 'other' && <Optional />}
            </label>
            <textarea
              ref={ownerNoteRef}
              id={`${id}-owner-note`}
              className={cn(controlClass, 'min-h-20 resize-y')}
              maxLength={500}
              value={ownerReason}
              onChange={(e) => setOwnerReason(e.target.value)}
              aria-invalid={missing === 'reason' || undefined}
            />
            {missing === 'reason' && <FieldError>{MESSAGES.moderationReasonRequired}</FieldError>}
          </div>
        </>
      )}

      <div className={fieldClass}>
        <label htmlFor={`${id}-note`} className={labelClass}>
          Nota interna
          {decision !== 'no_action' && <Optional />}
        </label>
        <textarea
          ref={noteRef}
          id={`${id}-note`}
          className={cn(controlClass, 'min-h-16 resize-y')}
          maxLength={500}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (missing === 'note') setMissing(null);
          }}
          aria-invalid={missing === 'note' || undefined}
          aria-describedby={missing === 'note' ? `${id}-note-error` : undefined}
        />
        {missing === 'note' && (
          <FieldError id={`${id}-note-error`}>{MESSAGES.noteRequired}</FieldError>
        )}
      </div>

      {failure && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 text-ink"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
          <p className="m-0">{failure}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="sm" loading={sending} onClick={() => void resolve()}>
          {sending ? 'A resolver…' : 'Resolver denúncia'}
        </Button>
        <span className={smallClass}>
          Resolve também as outras abertas sobre isto. Quem denunciou recebe «A tua denúncia foi
          analisada.»
        </span>
      </div>
    </>
  );
}

function Optional() {
  return (
    <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
      {' '}
      (opcional)
    </span>
  );
}
