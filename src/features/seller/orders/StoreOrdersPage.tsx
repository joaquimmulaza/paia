// Ecrã V07 · Pedidos recebidos. Três separadores: «Novos · N» (do mais antigo para o mais
// recente, como a base devolve), «Em curso · N» e «Terminados». Cada linha liga ao pedido.
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/features/catalog/components/LoadError';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { useLoadMoreFocus } from '@/features/catalog/use-load-more-focus';
import { STATUS_TAG } from '@/features/orders/labels';
import { useStoreOrderCounts, useStoreOrders } from '@/features/orders/queries';
import type { StoreOrderSummary, StoreOrdersFilter } from '@/features/orders/types';
import { formatKz } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn, focusRing } from '@/lib/utils';
import { BackLink } from '../components/seller-ui';
import { itemsText, rowDetail } from './seller-order-text';

const PARAM: Record<StoreOrdersFilter, string | null> = {
  new: null,
  active: 'em-curso',
  done: 'terminados',
};

const LIST_NAME: Record<StoreOrdersFilter, string> = {
  new: 'Pedidos novos',
  active: 'Pedidos em curso',
  done: 'Pedidos terminados',
};

const EMPTY: Record<StoreOrdersFilter, string> = {
  new: 'Não tens pedidos novos.',
  active: 'Não tens pedidos em curso.',
  done: 'Ainda não tens pedidos terminados.',
};

export const chipClass = cn(
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-md border-2 border-ink bg-surface px-3.5',
  'font-display text-[13px] leading-4 font-bold tracking-[0.04em] text-ink uppercase',
  'touch-manipulation [-webkit-tap-highlight-color:transparent]',
  'aria-pressed:bg-ink aria-pressed:text-on-ink not-aria-pressed:active:bg-brand-tint',
  focusRing,
);
const kicker = 'm-0 font-display text-label font-bold tracking-[0.08em] uppercase';

/** d-row: a linha inteira liga ao pedido. Partilhada com o «Precisa de ti» do painel. */
export const rowClass = cn(
  'flex min-h-[60px] items-center gap-3 px-3.5 py-2.5 text-ink no-underline',
  'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
  focusRing,
  '-outline-offset-[3px]',
);

function OrderRow({ order, now }: { order: StoreOrderSummary; now: Date }) {
  const tag = STATUS_TAG[order.status];
  return (
    <Link to={`/vender/pedidos/${order.code}`} className={rowClass}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-body text-[15px] leading-5 font-bold wrap-break-word">
          #{order.code} · {itemsText(order)}
        </span>{' '}
        <span className="font-body text-small font-medium text-ink-muted">
          {formatKz(order.totalKz)} · {rowDetail(order, now)}
        </span>
      </span>{' '}
      <span className={cn(tagClass[tag.variant], 'shrink-0')}>{tag.label}</span>
    </Link>
  );
}

function OrderList({ filter, now }: { filter: StoreOrdersFilter; now: Date }) {
  const query = useStoreOrders(filter);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const listRef = useRef<HTMLUListElement>(null);
  const markLoadMore = useLoadMoreFocus(listRef, items.length, filter, query.isFetchNextPageError);
  const [attempt, setAttempt] = useState(0);

  if (query.isPending) {
    return (
      <div key={attempt} role="status" className="flex flex-col gap-3">
        <span className="sr-only">A carregar os pedidos…</span>
        {[0, 1, 2].map((i) => (
          <span key={i} aria-hidden="true" className="block h-16 rounded-md bg-brand-tint" />
        ))}
      </div>
    );
  }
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
      {filter === 'new' && items.length > 0 && (
        <h2 className={kicker}>Novos · responde para o comprador saber</h2>
      )}
      {items.length === 0 ? (
        <p
          role="status"
          className="m-0 rounded-lg border-2 border-ink bg-surface px-4 py-4.5 font-body text-body text-ink"
        >
          {EMPTY[filter]}
        </p>
      ) : (
        <ul
          ref={listRef}
          aria-label={LIST_NAME[filter]}
          className="m-0 flex list-none flex-col overflow-hidden rounded-md border border-ink bg-surface p-0"
        >
          {items.map((o) => (
            <li key={o.id} className="border-t border-line-muted first:border-t-0">
              <OrderRow order={o} now={now} />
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

function tabOf(param: string | null): StoreOrdersFilter {
  if (param === PARAM.active) return 'active';
  if (param === PARAM.done) return 'done';
  return 'new';
}

export function StoreOrdersPage() {
  useDocumentTitle('Pedidos recebidos');
  const now = useNow(60_000);
  const [params, setParams] = useSearchParams();
  const tab = tabOf(params.get('ver'));
  const counts = useStoreOrderCounts();

  const tabs: { filter: StoreOrdersFilter; label: string }[] = [
    { filter: 'new', label: counts.data ? `Novos · ${counts.data.newCount}` : 'Novos' },
    {
      filter: 'active',
      label: counts.data ? `Em curso · ${counts.data.activeCount}` : 'Em curso',
    },
    { filter: 'done', label: 'Terminados' },
  ];

  return (
    <PageShell
      nav="perfil"
      header={
        <AppHeader
          start={<BackLink to="/vender/loja" label="Voltar ao painel" />}
          title="Pedidos recebidos"
        />
      }
      className="gap-3.5"
    >
      {/* d-tabs: uma linha só, com deslocação horizontal se faltar espaço. */}
      <div
        role="group"
        aria-label="Filtrar pedidos"
        className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
      >
        {tabs.map((t) => (
          <button
            key={t.filter}
            type="button"
            aria-pressed={tab === t.filter}
            onClick={() => {
              const value = PARAM[t.filter];
              setParams(value ? { ver: value } : {}, { replace: true });
            }}
            className={cn(chipClass, 'border px-3')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <OrderList key={tab} filter={tab} now={now} />
      <p className="m-0 font-body text-small font-medium text-ink-muted">
        Vês os dados de entrega dos pedidos desta loja. O telefone do comprador só aparece depois de
        aceitares.
      </p>
    </PageShell>
  );
}
