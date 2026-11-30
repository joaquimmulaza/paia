// Ecrã C09 · Pedidos enviados: os pedidos do grupo acabado de criar, lidos de `list_my_orders`
// (em curso). Os pedidos novos estão sempre na primeira página (os mais recentes primeiro).
import { Check } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { LoadError } from '@/features/catalog/components/LoadError';
import { NotFoundState } from '@/features/catalog/components/NotFoundState';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { locationSummary, STATUS_TAG } from '@/features/orders/labels';
import { useMyOrders } from '@/features/orders/queries';
import type { OrderSummary } from '@/features/orders/types';
import { formatKz } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { cn, focusRing } from '@/lib/utils';
import { productsLabel } from './cart-lines';

function statusTagClass(variant: string): string {
  return (tagClass as Record<string, string>)[variant] ?? tagClass.neutral;
}

function leadText(n: number): string {
  return n === 1
    ? 'Enviámos 1 pedido. O vendedor vai aceitar ou recusar. Recebes uma notificação quando responder.'
    : `Enviámos ${n} pedidos. Cada vendedor vai aceitar ou recusar o seu. Recebes uma notificação quando responderem.`;
}

/** s-ticket: o talão de um pedido, que liga ao pedido. */
function Ticket({ order }: { order: OrderSummary }) {
  const tag = STATUS_TAG[order.status];
  return (
    <Link
      to={`/pedidos/${order.code}`}
      className={cn(
        'flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink no-underline',
        'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
        focusRing,
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <strong className="font-body text-body font-bold wrap-break-word">{order.storeName}</strong>
        <span className={cn(statusTagClass(tag.variant), 'shrink-0')}>{tag.label}</span>
      </span>
      <span className="font-body text-caption font-medium text-ink-muted">
        Pedido #{order.code} · {productsLabel(order.itemCount)}
      </span>
      <span aria-hidden="true" className="my-1 border-t-2 border-dashed border-ink" />
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-body text-caption font-medium text-ink-muted">
          {locationSummary(order)}
        </span>
        <span className="font-display text-base font-bold whitespace-nowrap">
          {formatKz(order.totalKz)}
        </span>
      </span>
    </Link>
  );
}

export function CheckoutDonePage() {
  const { grupo = '' } = useParams();
  const query = useMyOrders('active');
  const orders = (query.data?.pages[0]?.items ?? []).filter((o) => o.checkoutGroupId === grupo);
  const notFound = query.isSuccess && orders.length === 0;
  const one = orders.length === 1;
  useDocumentTitle(notFound ? 'Não encontrado' : one ? 'Pedido enviado' : 'Pedidos enviados');

  return (
    <PageShell header={null} className="gap-5.5 pt-8">
      {query.isPending && (
        <CatalogSkeleton
          variant="section"
          label="A carregar os pedidos…"
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isError && (
        <LoadError
          error={query.error}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      {notFound && <NotFoundState text="Estes pedidos não existem ou não são teus." />}
      {orders.length > 0 && (
        <>
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-lg border-2 border-ink bg-brand shadow-hard"
          >
            <Check className="size-8" />
          </span>
          <h1 className="m-0 font-display text-display-xl font-bold uppercase">
            {one ? 'Pedido ' : 'Pedidos '}
            <mark className="rounded-sm bg-brand px-1.5 text-ink">
              {one ? 'enviado' : 'enviados'}
            </mark>
          </h1>
          <p role="status" className="m-0 font-body text-body-lg">
            {leadText(orders.length)}
          </p>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {orders.map((o) => (
              <li key={o.id}>
                <Ticket order={o} />
              </li>
            ))}
          </ul>
          <section aria-labelledby="c09-next" className="flex flex-col gap-2.5">
            <h2
              id="c09-next"
              className="m-0 font-display text-label font-bold tracking-[0.08em] uppercase"
            >
              O que acontece a seguir
            </h2>
            <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
              {[
                'O vendedor aceita e confirma o local, ou propõe outro.',
                'Quando ele aceitar, vês o telefone dele no pedido.',
                'Pagas diretamente ao vendedor, na entrega ou como combinarem.',
              ].map((text) => (
                <li
                  key={text}
                  className="grid grid-cols-[12px_minmax(0,1fr)] gap-2.5 font-body text-[14px] leading-5"
                >
                  <span aria-hidden="true" className="mt-[5px] size-2.5 rounded-full bg-ink" />
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </section>
          <div className="flex flex-col gap-3.5">
            <Button asChild className="w-full">
              <Link to="/pedidos">Ver os meus pedidos</Link>
            </Button>
            <Button asChild variant="secondary" className="w-full">
              <Link to="/">Continuar a explorar</Link>
            </Button>
          </div>
        </>
      )}
    </PageShell>
  );
}
