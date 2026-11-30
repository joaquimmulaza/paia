// Ecrãs V04, V04b e V04c · Painel da loja. Os números dos produtos vêm de get_my_store; os dos
// pedidos, de count_store_orders; «Precisa de ti» lista os pedidos novos (do mais antigo para o
// mais recente) e assinala os que esperam há mais de 2 horas. As avaliações entram no F4.
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { MODE_LABEL } from '@/features/orders/labels';
import { useStoreOrderCounts, useStoreOrders } from '@/features/orders/queries';
import type { StoreOrderSummary } from '@/features/orders/types';
import { formatKz } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn, focusRing } from '@/lib/utils';
import { useApprovedStore } from './components/approved-store';
import { BackLink, h2Class } from './components/seller-ui';
import { StoreTag } from './components/StoreTag';
import { agoText, isStale, waitingText } from './orders/seller-order-text';
import { rowClass as orderRowClass } from './orders/StoreOrdersPage';
import { FILTER_PARAM } from './product-filters';

const back = <BackLink to="/perfil" label="Voltar ao perfil" />;

/** Quantos pedidos novos aparecem em «Precisa de ti». */
const NEEDS_YOU = 5;

const statClass = cn(
  'flex flex-col gap-0.5 rounded-md border border-ink bg-surface px-3.5 py-3 text-ink no-underline',
  'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
  focusRing,
);
const statValueClass = 'block font-display text-[26px] leading-[30px] font-bold';
const statLabelClass = 'block font-body text-caption font-medium text-ink-muted';
const rowClass = cn(
  'flex min-h-[60px] items-center gap-3 border-t border-line-muted px-3.5 py-2.5 text-left text-ink no-underline first:border-t-0',
  'touch-manipulation [-webkit-tap-highlight-color:transparent]',
  focusRing,
  '-outline-offset-[3px]',
);
const rowTitleClass = 'm-0 font-body text-[15px] leading-5 font-bold';

export function StoreDashboardPage() {
  const { store, gate } = useApprovedStore(<AppHeader start={back} title="A minha loja" />);
  useDocumentTitle(store?.name ?? 'A minha loja');
  const counts = useStoreOrderCounts({ enabled: !!store });
  if (!store) return gate;
  const newCount = counts.data?.newCount ?? 0;

  const stats = [
    { value: store.publishedProductsCount, label: 'Publicados', filter: 'published' },
    { value: store.soldOutProductsCount, label: 'Esgotados', filter: 'sold_out' },
    { value: store.hiddenProductsCount, label: 'Ocultos', filter: 'hidden' },
  ] as const;

  return (
    <PageShell
      nav="perfil"
      header={<AppHeader start={back} title={store.name} actions={<StoreTag kind="approved" />} />}
      className="gap-4.5"
    >
      {store.publishedProductsCount === 0 && (
        <section
          aria-labelledby="primeiro-produto"
          className="flex flex-col gap-2.5 rounded-lg border-2 border-ink bg-brand-tint p-4 text-ink shadow-hard"
        >
          <h2 id="primeiro-produto" className={h2Class}>
            Publica o primeiro produto
          </h2>
          <p className="m-0 font-body text-caption font-medium">
            A tua loja já aparece em «Lojas». Sem produtos, os compradores ainda não têm nada para
            ver.
          </p>
          <Button asChild variant="primary" className="w-full">
            <Link to="/vender/produtos/novo">Publicar produto</Link>
          </Button>
        </section>
      )}

      <ul aria-label="Pedidos" className="m-0 grid list-none grid-cols-2 gap-2.5 p-0">
        <li className="flex min-w-0">
          <Link to="/vender/pedidos" className={cn(statClass, 'w-full bg-brand-tint')}>
            <b className={statValueClass}>{newCount}</b>{' '}
            <span className={statLabelClass}>Pedidos novos</span>
          </Link>
        </li>
        <li className="flex min-w-0">
          <Link to="/vender/pedidos?ver=em-curso" className={cn(statClass, 'w-full')}>
            <b className={statValueClass}>{counts.data?.activeCount ?? 0}</b>{' '}
            <span className={statLabelClass}>Em curso</span>
          </Link>
        </li>
      </ul>

      <ul aria-label="Produtos" className="m-0 grid list-none grid-cols-3 gap-2.5 p-0">
        {stats.map((s) => (
          <li key={s.filter} className="flex min-w-0">
            <Link
              to={`/vender/produtos?filtro=${FILTER_PARAM[s.filter]}`}
              className={cn(statClass, 'w-full')}
            >
              <b className={statValueClass}>{s.value}</b>{' '}
              <span className={statLabelClass}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {store.publishedProductsCount > 0 && (
        <Button asChild variant="primary" className="w-full">
          <Link to="/vender/produtos/novo">Publicar produto</Link>
        </Button>
      )}

      {newCount > 0 && <NeedsYou />}

      <nav
        aria-label="Gerir loja"
        className="flex flex-col overflow-hidden rounded-md border border-ink bg-surface"
      >
        <Link to="/vender/pedidos" className={cn(rowClass, 'active:bg-brand-tint')}>
          <span className={cn(rowTitleClass, 'min-w-0 flex-1 truncate')}>Pedidos recebidos</span>
          {newCount > 0 && (
            <span
              aria-label={newCount === 1 ? '1 novo' : `${newCount} novos`}
              className="inline-flex min-w-6 items-center justify-center rounded-full border-2 border-ink bg-brand px-1.5 font-display text-[13px] leading-5 font-bold text-ink"
            >
              {newCount}
            </span>
          )}
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
        </Link>
        <NavRow to="/vender/produtos">Produtos</NavRow>
        <NavRow to="/vender/loja/editar">Editar loja</NavRow>
        <NavRow to={`/loja/${store.slug}`}>Ver a loja como comprador</NavRow>
      </nav>
    </PageShell>
  );
}

function NavRow({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={cn(rowClass, 'active:bg-brand-tint')}>
      <span className={cn(rowTitleClass, 'min-w-0 flex-1 truncate')}>{children}</span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
    </Link>
  );
}

/** «Precisa de ti»: os pedidos novos; os que esperam há mais de 2 horas em warning-tint. */
function NeedsYou() {
  const now = useNow(60_000);
  const query = useStoreOrders('new');
  const items = (query.data?.pages.flatMap((p) => p.items) ?? []).slice(0, NEEDS_YOU);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="precisa-de-ti" className="flex flex-col gap-2">
      <h2 id="precisa-de-ti" className={h2Class}>
        Precisa de ti
      </h2>
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-md border border-ink bg-surface p-0">
        {items.map((o) => (
          <li key={o.id} className="border-t border-line-muted first:border-t-0">
            <NewOrderRow order={o} now={now} />
          </li>
        ))}
      </ul>
      <p className="m-0 font-body text-small font-medium text-ink-muted">
        Os pedidos não expiram. O comprador pode cancelar enquanto esperas.
      </p>
    </section>
  );
}

function NewOrderRow({ order, now }: { order: StoreOrderSummary; now: Date }) {
  const stale = isStale(order.createdAt, now);
  return (
    <Link
      to={`/vender/pedidos/${order.code}`}
      className={cn(orderRowClass, stale && 'bg-warning-tint')}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-body text-[15px] leading-5 font-bold wrap-break-word">
          #{order.code} · Novo pedido · {formatKz(order.totalKz)}
        </span>{' '}
        {stale ? (
          <span className="font-body text-small font-medium text-ink">
            <strong>{waitingText(order.createdAt, now)}</strong> {MODE_LABEL[order.mode]}
          </span>
        ) : (
          <span className="font-body text-small font-medium text-ink-muted">
            {MODE_LABEL[order.mode]} · {agoText(order.createdAt, now)}
          </span>
        )}
      </span>{' '}
      <span className={cn(tagClass.waiting, 'shrink-0')}>Responder</span>
    </Link>
  );
}
