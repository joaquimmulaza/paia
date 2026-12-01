// K05 · Avaliar a compra (e K05b). Só com o pedido concluído, sem avaliação e no prazo; senão,
// um estado sem formulário que leva ao pedido. Depois de publicar, volta ao pedido com o aviso.
import { CircleAlert } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { EmptyState } from '@/features/catalog/components/EmptyState';
import { LoadError } from '@/features/catalog/components/LoadError';
import { NotFoundState } from '@/features/catalog/components/NotFoundState';
import { useMyOrder } from '@/features/orders/queries';
import type { OrderDetail } from '@/features/orders/types';
import {
  controlClass,
  FieldError,
  fieldClass,
  hintClass,
} from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { useDocumentTitle } from '@/lib/use-document-title';
import { cn } from '@/lib/utils';
import { buyerActions } from './order-actions';
import { useCreateReview } from './queries';
import { RatingPicker } from './RatingPicker';

export const COMMENT_MAX = 500;
const PUBLISHED = 'Avaliação publicada. Obrigado!';

export function ReviewPage() {
  const { codigo = '' } = useParams();
  const query = useMyOrder(codigo);
  // O prazo avalia-se ao abrir: o formulário não desaparece enquanto se escreve; o servidor
  // recusa com REVIEW_WINDOW_CLOSED se entretanto passar.
  const [now] = useState(() => new Date());
  useDocumentTitle('Avaliar');
  const order = query.data;

  return (
    <PageShell
      header={
        <AppHeader back={`/pedidos/${codigo}`} backLabel="Voltar ao pedido" title="Avaliar" />
      }
      className="gap-5"
    >
      {query.isPending && (
        <CatalogSkeleton label="A carregar o pedido…" onRetry={() => void query.refetch()} />
      )}
      {query.isError && (
        <LoadError
          error={query.error}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isSuccess && !order && <NotFoundState text="Este pedido não existe ou não é teu." />}
      {order && <ReviewBody order={order} now={now} />}
    </PageShell>
  );
}

function ReviewBody({ order, now }: { order: OrderDetail; now: Date }) {
  const back = `/pedidos/${order.code}`;
  if (!buyerActions(order, now).canReview) {
    const [title, text] = order.review
      ? ['Já avaliaste este pedido', 'A tua avaliação está no pedido e na página da loja.']
      : order.status === 'completed'
        ? ['Já não dá para avaliar', MESSAGES.reviewWindowClosed]
        : ['Ainda não podes avaliar', 'Só podes avaliar depois de o pedido estar concluído.'];
    return (
      <>
        <StoreLine order={order} />
        <EmptyState
          title={title}
          text={text}
          action={
            <Button asChild>
              <Link to={back}>Ver o pedido</Link>
            </Button>
          }
        />
      </>
    );
  }
  return <ReviewForm order={order} />;
}

function StoreLine({ order }: { order: OrderDetail }) {
  return (
    <Link
      to={`/loja/${order.store.slug}`}
      className="flex items-center gap-3 rounded-lg border-2 border-ink bg-surface p-3 text-ink no-underline"
    >
      <span className="flex flex-1 flex-col gap-0.5">
        <strong className="font-body text-body">{order.store.name}</strong>
        <span className="font-body text-caption font-medium text-ink-muted">
          Pedido #{order.code} · {order.status === 'completed' ? 'Concluído' : 'Em curso'}
        </span>
      </span>
    </Link>
  );
}

function ReviewForm({ order }: { order: OrderDetail }) {
  const id = useId();
  const navigate = useNavigate();
  const create = useCreateReview();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const pickerRef = useRef<HTMLFieldSetElement>(null);
  const back = `/pedidos/${order.code}`;

  async function publish() {
    if (create.isPending) return;
    setFailure(null);
    if (!rating) {
      setMissing(true);
      pickerRef.current?.querySelector('button')?.focus();
      return;
    }
    try {
      await create.mutateAsync({
        orderId: order.id,
        storeSlug: order.store.slug,
        rating,
        comment: comment.trim() || null,
      });
      toast.success(PUBLISHED);
      navigate(back);
    } catch (e) {
      if (
        e instanceof RpcError &&
        (e.code === 'ALREADY_REVIEWED' || e.code === 'REVIEW_WINDOW_CLOSED')
      ) {
        toast.error(e.message);
        navigate(back);
        return;
      }
      setFailure(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    }
  }

  return (
    <>
      <StoreLine order={order} />
      <h2 className="m-0 font-display text-[32px] leading-[34px] font-bold tracking-[-0.03em] uppercase">
        Como correu?
      </h2>
      <div className="flex flex-col gap-2">
        <RatingPicker
          ref={pickerRef}
          value={rating}
          onChange={(n) => {
            setRating(n);
            setMissing(false);
          }}
          errorId={missing ? `${id}-rating-error` : undefined}
        />
        {missing && <FieldError id={`${id}-rating-error`}>{MESSAGES.invalidRating}</FieldError>}
      </div>
      <div className={fieldClass}>
        <label
          htmlFor={`${id}-comment`}
          className="font-display text-label font-bold text-ink uppercase"
        >
          Comentário
          <span className="font-body font-medium tracking-normal text-ink-muted normal-case">
            {' '}
            (opcional)
          </span>
        </label>
        <textarea
          id={`${id}-comment`}
          className={cn(controlClass, 'min-h-24 resize-y')}
          maxLength={COMMENT_MAX}
          placeholder="O que correu bem? O que podia ser melhor?"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          aria-describedby={`${id}-count ${id}-hint`}
        />
        <p id={`${id}-count`} className={hintClass}>
          {comment.length} de {COMMENT_MAX}
        </p>
        <p id={`${id}-hint`} className={hintClass}>
          Aparece na página da loja, sem o teu nome completo nem os teus contactos.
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
      <div className="flex flex-col gap-3.5">
        <Button className="w-full" loading={create.isPending} onClick={() => void publish()}>
          {create.isPending ? 'A publicar…' : 'Publicar avaliação'}
        </Button>
        <Button asChild variant="link" className="self-center">
          <Link to={back}>Agora não</Link>
        </Button>
      </div>
      <p className="m-0 font-body text-small font-medium text-ink-muted">
        Só podes avaliar uma vez por pedido, e só depois de ele estar concluído.
      </p>
    </>
  );
}
