// Ecrã C10 · Os meus pedidos, e o K06 sem pedidos nenhuns. Dois separadores: «Em curso · N»
// (com os terminados recentemente por baixo, como no canvas) e «Terminados». Cada cartão liga ao
// pedido, com a etiqueta e a frase do que falta fazer.
import { Check, MapPin, ReceiptText } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { comingSoon } from '@/components/paia/ComingSoon';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { productsLabel } from '@/features/cart/cart-lines';
import { EmptyState } from '@/features/catalog/components/EmptyState';
import { LoadError } from '@/features/catalog/components/LoadError';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { useLoadMoreFocus } from '@/features/catalog/use-load-more-focus';
import { formatKz } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn, focusRing } from '@/lib/utils';
import { STATUS_TAG } from './labels';
import { isSellerCounter, sentLine } from './order-text';
import { useMyOrders } from './queries';
import type { MyOrdersFilter, OrderSummary } from './types';

/** Quantos terminados aparecem por baixo dos pedidos em curso. */
const RECENT_DONE = 3;

const chipClass = cn(
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-md border-2 border-ink bg-surface px-3.5',
  'font-display text-[13px] leading-4 font-bold tracking-[0.04em] text-ink uppercase',
  'touch-manipulation [-webkit-tap-highlight-color:transparent]',
  'aria-pressed:bg-ink aria-pressed:text-on-ink not-aria-pressed:active:bg-brand-tint',
  focusRing,
);
const kicker = 'm-0 font-display text-label font-bold tracking-[0.08em] uppercase';
const actionLine = 'flex items-start gap-2 font-body text-[14px] leading-5 font-bold';

function CardBody({ order, now }: { order: OrderSummary; now: Date }) {
  const tag = STATUS_TAG[order.status];
  return (
    <>
      <span className="flex items-start justify-between gap-3">
        <strong className="min-w-0 font-body text-body font-bold wrap-break-word">
          {order.storeName}
        </strong>
        <span className={cn(tagClass[tag.variant], 'shrink-0')}>{tag.label}</span>
      </span>
      <span className="font-body text-caption font-medium text-ink-muted">
        #{order.code} · {productsLabel(order.itemCount)} · {formatKz(order.totalKz)}
      </span>
      {isSellerCounter(order) && (
        <span className={actionLine}>
          <MapPin aria-hidden="true" className="size-4.5 shrink-0" />O vendedor propôs outro local.
          Responde.
        </span>
      )}
      {order.status === 'delivered' && (
        <span className={actionLine}>
          <Check aria-hidden="true" className="size-4.5 shrink-0" />
          Confirma que recebeste.
        </span>
      )}
      {order.status === 'pending_seller' && (
        <span className="font-body text-small font-medium text-ink-muted">
          {sentLine(order.createdAt, now)}
        </span>
      )}
    </>
  );
}

const cardClass =
  'flex flex-col gap-2.5 rounded-lg border-2 border-ink bg-surface px-4 py-3.5 text-ink';
const linkClass = cn(
  'no-underline text-ink touch-manipulation [-webkit-tap-highlight-color:transparent]',
  focusRing,
);

/** s-order: o cartão inteiro liga ao pedido; os que precisam de ti têm sombra (s-order--live). */
function OrderCard({ order, now }: { order: OrderSummary; now: Date }) {
  if (order.status === 'completed') {
    // «Avaliar esta compra» é um botão: fica fora da ligação, dentro do mesmo cartão.
    return (
      <div className={cardClass}>
        <Link
          to={`/pedidos/${order.code}`}
          className={cn(linkClass, 'flex flex-col gap-2.5 rounded-sm active:bg-brand-tint')}
        >
          <CardBody order={order} now={now} />
        </Link>
        <button
          type="button"
          onClick={comingSoon}
          className={cn(
            'inline-flex min-h-11 cursor-pointer items-center self-start rounded-sm font-body text-[14px] leading-5 font-bold text-brand-text',
            'touch-manipulation [-webkit-tap-highlight-color:transparent] active:text-ink',
            focusRing,
          )}
        >
          Avaliar esta compra
        </button>
      </div>
    );
  }
  return (
    <Link
      to={`/pedidos/${order.code}`}
      className={cn(
        cardClass,
        linkClass,
        'active:bg-brand-tint',
        order.needsAction && 'shadow-hard',
        isSellerCounter(order) && 'bg-brand-tint',
      )}
    >
      <CardBody order={order} now={now} />
    </Link>
  );
}

function Skeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">A carregar os pedidos…</span>
      {[0, 1, 2].map((i) => (
        <span key={i} aria-hidden="true" className="block h-24 rounded-lg bg-brand-tint" />
      ))}
    </div>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="m-0 rounded-lg border-2 border-ink bg-surface px-4 py-4.5 font-body text-body text-ink"
    >
      {children}
    </p>
  );
}

function OrderList({ filter, now }: { filter: MyOrdersFilter; now: Date }) {
  const query = useMyOrders(filter);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const listRef = useRef<HTMLUListElement>(null);
  const markLoadMore = useLoadMoreFocus(listRef, items.length, filter, query.isFetchNextPageError);
  // Remonta o esqueleto a cada nova tentativa (o leitor de ecrã volta a ouvir o estado).
  const [attempt, setAttempt] = useState(0);

  if (query.isPending) return <Skeleton key={attempt} />;
  if (query.isError && !query.isFetchNextPageError) {
    return (
      <LoadError
        error={query.error}
        retrying={query.isFetching}
        onRetry={() => {
          setAttempt((a) => a + 1);
          void query.refetch();
        }}
      />
    );
  }
  return (
    <>
      {items.length === 0 ? (
        <Note>
          {filter === 'active'
            ? 'Não tens pedidos em curso.'
            : 'Ainda não tens pedidos terminados.'}
        </Note>
      ) : (
        <ul
          ref={listRef}
          aria-label={filter === 'active' ? 'Pedidos em curso' : 'Pedidos terminados'}
          className="m-0 flex list-none flex-col gap-4 p-0"
        >
          {items.map((o) => (
            <li key={o.id}>
              <OrderCard order={o} now={now} />
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <Button
          variant="secondary"
          className="self-center"
          loading={query.isFetchingNextPage}
          onClick={() => {
            markLoadMore();
            void query.fetchNextPage();
          }}
        >
          Carregar mais
        </Button>
      )}
      {query.isFetchNextPageError && (
        <LoadError
          error={query.error}
          retrying={query.isFetchingNextPage}
          onRetry={() => {
            markLoadMore();
            void query.fetchNextPage();
          }}
        />
      )}
    </>
  );
}

/** «Terminados recentemente», por baixo dos pedidos em curso. */
function RecentDone({ items, now }: { items: OrderSummary[]; now: Date }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="c10-recent" className="mt-2 flex flex-col gap-4">
      <h2 id="c10-recent" className={kicker}>
        Terminados recentemente
      </h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {items.slice(0, RECENT_DONE).map((o) => (
          <li key={o.id}>
            <OrderCard order={o} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OrdersPage() {
  useDocumentTitle('Pedidos');
  const now = useNow(60_000);
  const [params, setParams] = useSearchParams();
  const tab: MyOrdersFilter = params.get('ver') === 'terminados' ? 'done' : 'active';
  const active = useMyOrders('active');
  const done = useMyOrders('done');

  const activeItems = active.data?.pages.flatMap((p) => p.items) ?? [];
  const doneItems = done.data?.pages.flatMap((p) => p.items) ?? [];
  const none =
    active.isSuccess && done.isSuccess && activeItems.length === 0 && doneItems.length === 0;
  const activeLabel = active.isSuccess
    ? `Em curso · ${activeItems.length}${active.hasNextPage ? '+' : ''}`
    : 'Em curso';

  return (
    <PageShell header={<AppHeader title="Os meus pedidos" />} nav="pedidos" className="gap-4">
      {none ? (
        <EmptyState
          icon={ReceiptText}
          title="Ainda não tens pedidos"
          text="Quando fizeres um pedido, acompanhas aqui cada passo até à entrega."
          className="my-auto shadow-hard"
          action={
            <Button asChild>
              <Link to="/">Explorar produtos</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div role="group" aria-label="Mostrar pedidos" className="flex gap-2">
            <button
              type="button"
              aria-pressed={tab === 'active'}
              onClick={() => setParams({}, { replace: true })}
              className={chipClass}
            >
              {activeLabel}
            </button>
            <button
              type="button"
              aria-pressed={tab === 'done'}
              onClick={() => setParams({ ver: 'terminados' }, { replace: true })}
              className={chipClass}
            >
              Terminados
            </button>
          </div>
          <OrderList key={tab} filter={tab} now={now} />
          {tab === 'active' && active.isSuccess && <RecentDone items={doneItems} now={now} />}
        </>
      )}
    </PageShell>
  );
}
