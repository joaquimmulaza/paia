// Ecrãs C07 · Carrinho e C07b · Produtos que mudaram.
import { CircleAlert, ShoppingCart, Store } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { BackButton } from '@/features/catalog/components/BackButton';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { EmptyState } from '@/features/catalog/components/EmptyState';
import { LoadError } from '@/features/catalog/components/LoadError';
import { MESSAGES } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/use-document-title';
import {
  cartTotal,
  formatTotalKz,
  groupByStore,
  lineProblem,
  ordersLabel,
  type StoreGroup,
} from './cart-lines';
import { CartLine } from './components/CartLine';
import { useAddToCart, useCart, useRemoveFromCart, useSetCartQuantity } from './queries';
import { clearRequestId, takePendingAdd } from './storage';
import { ADDED_TO_CART } from './texts';
import { addErrorText } from './use-add-to-cart';
import type { CartLine as Line } from './types';

const TOAST_MS = 4000;

/** «2 produtos mudaram desde que os juntaste. Corrige-os para continuar.» (folha X03). */
function changedText(n: number): string {
  return n === 1
    ? '1 produto mudou desde que o juntaste. Corrige-o para continuar.'
    : `${n} produtos mudaram desde que os juntaste. Corrige-os para continuar.`;
}

/** Depois de entrar pelo C06, junta o produto que o visitante escolheu (uma só vez). */
function usePendingAdd() {
  const add = useAddToCart();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const pending = takePendingAdd();
    if (!pending) return;
    add.mutate(pending, {
      onSuccess: () => toast.success(ADDED_TO_CART, { duration: TOAST_MS }),
      onError: (e) => toast.error(addErrorText(e, ''), { duration: TOAST_MS }),
    });
  }, [add]);
}

function StoreSection({
  group,
  index,
  total,
  busyId,
  onQuantity,
  onRemove,
}: {
  group: StoreGroup;
  index: number;
  total: number;
  busyId: string | undefined;
  onQuantity: (line: Line, quantity: number) => void;
  onRemove: (line: Line) => void;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col rounded-lg border-2 border-ink bg-surface p-4 shadow-hard"
    >
      <div className="mb-1 flex items-center justify-between gap-3 border-b-2 border-dashed border-ink pb-3">
        <h2
          id={titleId}
          className="m-0 font-display text-label font-bold tracking-[0.08em] wrap-break-word uppercase"
        >
          {group.storeName}
        </h2>
        <span className="shrink-0 font-body text-small font-medium text-ink-muted">
          Pedido {index + 1} de {total}
        </span>
      </div>
      <ul className="m-0 list-none p-0">
        {group.lines.map((line) => (
          <CartLine
            key={line.productId}
            line={line}
            busy={busyId === line.productId}
            onQuantity={(q) => onQuantity(line, q)}
            onRemove={() => onRemove(line)}
          />
        ))}
      </ul>
      <div className="mt-1 flex items-baseline justify-between gap-3 border-t-2 border-dashed border-ink pt-3">
        <span className="font-body text-caption font-medium text-ink-muted">Subtotal da loja</span>
        <span data-testid="store-subtotal" className="font-display text-price font-bold">
          {formatTotalKz(group.subtotalKz)}
        </span>
      </div>
    </section>
  );
}

export function CartPage() {
  useDocumentTitle('Carrinho');
  usePendingAdd();
  const navigate = useNavigate();
  const cart = useCart();
  const setQuantity = useSetCartQuantity();
  const remove = useRemoveFromCart();
  const whyId = useId();

  const lines = cart.data ?? [];
  const groups = groupByStore(lines);
  const empty = cart.isSuccess && cart.data.length === 0;

  // Um carrinho vazio nunca deixa um `request_id` para trás: um carrinho igual montado depois
  // é outra compra e não pode receber o grupo antigo.
  useEffect(() => {
    if (empty) clearRequestId();
  }, [empty]);
  const changed = lines.filter((l) => lineProblem(l) !== null);
  const busyId = setQuantity.isPending
    ? setQuantity.variables?.productId
    : remove.isPending
      ? remove.variables
      : undefined;

  const fail = (line: Line) => (e: unknown) =>
    toast.error(addErrorText(e, line.productName), { duration: TOAST_MS });

  const onQuantity = (line: Line, quantity: number) =>
    setQuantity.mutate({ productId: line.productId, quantity }, { onError: fail(line) });
  const onRemove = (line: Line) => remove.mutate(line.productId, { onError: fail(line) });

  const footer =
    lines.length > 0 ? (
      <div className="flex flex-col gap-2.5 border-t-2 border-ink bg-surface px-5 pt-3.5 pb-[max(--spacing(4.5),env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-body text-caption font-medium text-ink-muted">
            Total · {ordersLabel(groups.length)}
          </span>
          <span data-testid="cart-total" className="font-display text-title font-bold">
            {formatTotalKz(cartTotal(groups))}
          </span>
        </div>
        {changed.length === 0 && (
          <p className="m-0 font-body text-small font-medium text-ink-muted">
            Pagas diretamente a cada vendedor, na entrega ou como combinarem.
          </p>
        )}
        <Button
          className="w-full"
          disabled={changed.length > 0}
          aria-describedby={changed.length > 0 ? whyId : undefined}
          onClick={() => navigate('/checkout/entrega')}
        >
          Continuar para a entrega
        </Button>
        {changed.length > 0 && (
          <p id={whyId} className="m-0 font-body text-small font-medium text-ink-muted">
            Corrige os produtos assinalados para continuar.
          </p>
        )}
      </div>
    ) : undefined;

  return (
    <PageShell
      header={<AppHeader start={<BackButton fallback="/" />} title="Carrinho" />}
      footer={footer}
      className="gap-5"
    >
      {cart.isPending && (
        <CatalogSkeleton
          variant="section"
          label="A carregar o carrinho…"
          onRetry={() => void cart.refetch()}
        />
      )}
      {cart.isError && (
        <LoadError
          error={cart.error}
          retrying={cart.isFetching}
          onRetry={() => void cart.refetch()}
        />
      )}
      {cart.isSuccess && lines.length === 0 && (
        <EmptyState
          icon={ShoppingCart}
          title={MESSAGES.cartEmpty}
          text="Junta produtos das lojas da universidade e envia o pedido daqui."
          action={
            <Button asChild variant="secondary">
              <Link to="/explorar">Explorar produtos</Link>
            </Button>
          }
        />
      )}
      {lines.length > 0 && (
        <>
          {changed.length > 0 ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-warning-tint px-3.5 py-3 font-body text-[14px] leading-5"
            >
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
              <p className="m-0">{changedText(changed.length)}</p>
            </div>
          ) : (
            groups.length > 1 && (
              <div className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-info-tint px-3.5 py-3 font-body text-[14px] leading-5">
                <Store aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
                <p className="m-0">
                  Tens produtos de <strong>{groups.length} lojas</strong>. Vamos criar{' '}
                  {groups.length} pedidos, um para cada loja. Cada vendedor aceita o seu.
                </p>
              </div>
            )
          )}
          {groups.map((group, i) => (
            <StoreSection
              key={group.storeId}
              group={group}
              index={i}
              total={groups.length}
              busyId={busyId}
              onQuantity={onQuantity}
              onRemove={onRemove}
            />
          ))}
        </>
      )}
    </PageShell>
  );
}
