// Ecrã C08 · Entrega por loja, com os estados do C07b («Quando?» e erros) e o S02.
//
// O envio é idempotente: o `request_id` nasce quando o ecrã abre (crypto.randomUUID) e repete-se
// em cada nova tentativa até ao sucesso ou a um erro de negócio, que garante que nada foi criado.
// Fica também no sessionStorage, ligado ao conteúdo do carrinho, para sobreviver a recarregar.
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, CircleAlert, ReceiptText } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { EmptyState } from '@/features/catalog/components/EmptyState';
import { LoadError } from '@/features/catalog/components/LoadError';
import { MESSAGES } from '@/lib/errors';
import { NETWORK, RpcError, UNKNOWN } from '@/lib/rpc';
import { useDocumentTitle } from '@/lib/use-document-title';
import { cn, focusRing } from '@/lib/utils';
import { CheckoutError as CheckoutFailure, type CheckoutErrorCode } from './api';
import {
  cartSignature,
  cartTotal,
  formatTotalKz,
  groupByStore,
  lineProblem,
  ordersLabel,
  productsLabel,
  type StoreGroup,
} from './cart-lines';
import { CheckoutError } from './components/CheckoutError';
import { DeliveryFields } from './components/DeliveryFields';
import {
  emptyDraft,
  toProposalInput,
  validateDraft,
  type DeliveryDraft,
  type DeliveryErrors,
} from './delivery';
import { cartKeys, useCart, useCreateCheckout } from './queries';
import { clearRequestId, loadRequestId, saveRequestId } from './storage';
import type { CartLine, DeliveryInput } from './types';

type View =
  | { kind: 'form' }
  | { kind: 'product'; code: CheckoutErrorCode; productName?: string }
  | { kind: 'emptyAfterSend' };

/** Os códigos em que a base pode ter criado os pedidos: repete-se com o mesmo `request_id`. */
const MAYBE_SENT: readonly string[] = [NETWORK, UNKNOWN];

/**
 * O nome do produto em causa. No PRICE_CHANGED o id do servidor é aproximado (Ruling 16): vale o
 * produto cujo preço mudou entre o que o ecrã mostrou e o carrinho relido.
 */
function productName(
  error: CheckoutFailure,
  shown: CartLine[],
  fresh: CartLine[] | undefined,
): string | undefined {
  if (error.code === 'PRICE_CHANGED') return priceChange(shown, fresh)?.productName;
  return [...(fresh ?? []), ...shown].find((l) => l.productId === error.productId)?.productName;
}

/** A primeira linha cujo preço mudou entre o carrinho mostrado e o relido (`undefined` se nenhuma). */
function priceChange(shown: CartLine[], fresh: CartLine[] | undefined): CartLine | undefined {
  const before = new Map(shown.map((l) => [l.productId, l.unitPriceKz]));
  return (fresh ?? []).find((l) => {
    const old = before.get(l.productId);
    return l.unitPriceKz !== null && old !== undefined && old !== null && old !== l.unitPriceKz;
  });
}

function StoreDelivery({
  group,
  draft,
  errors,
  now,
  onChange,
}: {
  group: StoreGroup;
  draft: DeliveryDraft;
  errors: DeliveryErrors;
  now: Date;
  onChange: (d: DeliveryDraft) => void;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3.5 rounded-lg border-2 border-ink bg-surface p-4 shadow-hard"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-dashed border-ink pb-3">
        <h2
          id={titleId}
          className="m-0 font-display text-label font-bold tracking-[0.08em] wrap-break-word uppercase"
        >
          {group.storeName} · {formatTotalKz(group.subtotalKz)}
        </h2>
        <span className="shrink-0 font-body text-small font-medium text-ink-muted">
          {productsLabel(group.lines.length)}
        </span>
      </div>
      <DeliveryFields value={draft} onChange={onChange} errors={errors} now={now} withNotes />
    </section>
  );
}

function SentMaybe() {
  return (
    <EmptyState
      headingLevel="h1"
      icon={ReceiptText}
      title={MESSAGES.cartEmpty}
      text={MESSAGES.cartEmptyAfterSend}
      action={
        <Button asChild>
          <Link to="/pedidos">Os meus pedidos</Link>
        </Button>
      }
    />
  );
}

export function CheckoutPage() {
  useDocumentTitle('Entrega');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // O que o C08 mostra é o que envia: sem releituras ao voltar ao separador.
  const cart = useCart({ refetchOnWindowFocus: false });
  const checkout = useCreateCheckout();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const [now, setNow] = useState(() => new Date());
  const [drafts, setDrafts] = useState<Record<string, DeliveryDraft>>({});
  const [errors, setErrors] = useState<Record<string, DeliveryErrors>>({});
  const [focusErrors, setFocusErrors] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: 'form' });
  // O carrinho tal como estava quando o C08 abriu: os totais e o `expected_total_kz` vêm daqui,
  // e uma releitura com outro preço mostra o S02 em vez de enviar um total que a pessoa não viu.
  const [snapshot, setSnapshot] = useState<CartLine[] | null>(null);
  const requestId = useRef<string | null>(null);
  const sending = useRef(false);
  const attempted = useRef(false);
  const done = useRef(false);

  const lines = snapshot ?? cart.data ?? [];
  const groups = groupByStore(lines);
  const signature = cartSignature(lines);

  // Quando o carrinho chega (sem nada a corrigir), fixa-o e dá-lhe o `request_id`: o guardado
  // para o mesmo carrinho há menos de 30 min, ou um novo.
  useEffect(() => {
    if (snapshot !== null || !cart.isSuccess || cart.data.length === 0) return;
    if (cart.data.some((l) => lineProblem(l) !== null)) return;
    const sig = cartSignature(cart.data);
    const stored = loadRequestId(sig);
    const id = stored ?? crypto.randomUUID();
    if (!stored) saveRequestId(sig, id);
    requestId.current = id;
    setSnapshot(cart.data);
  }, [snapshot, cart.isSuccess, cart.data]);

  // Uma releitura fora do envio (por exemplo ao voltar a ter rede) com outro preço: S02.
  useEffect(() => {
    if (!snapshot || sending.current || view.kind !== 'form') return;
    const changed = priceChange(snapshot, cart.data);
    if (changed) showPriceChanged(changed.productName);
  });

  useEffect(() => {
    if (focusErrors === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusErrors]);

  function showPriceChanged(name: string | undefined) {
    freshRequestId();
    setView({ kind: 'product', code: 'PRICE_CHANGED', productName: name });
  }

  function freshRequestId() {
    const id = crypto.randomUUID();
    requestId.current = id;
    saveRequestId(signature, id);
  }

  const draftOf = (storeId: string) => drafts[storeId] ?? emptyDraft();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending.current || groups.length === 0) return;
    const at = new Date();
    const found: Record<string, DeliveryErrors> = {};
    for (const g of groups) {
      const e = validateDraft(draftOf(g.storeId), at);
      if (Object.keys(e).length > 0) found[g.storeId] = e;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFocusErrors((n) => n + 1);
      return;
    }

    if (requestId.current === null) freshRequestId();
    const deliveries: DeliveryInput[] = groups.map((g) => {
      const p = toProposalInput(draftOf(g.storeId), at);
      return {
        storeId: g.storeId,
        expectedTotalKz: g.subtotalKz,
        mode: p.mode,
        building: p.building,
        room: p.room,
        meetingPoint: p.meetingPoint,
        preferredAt: p.preferredAt,
        notes: p.message,
      };
    });

    sending.current = true;
    attempted.current = true;
    setFormError(null);
    try {
      const group = await checkout.mutateAsync({
        requestId: requestId.current as string,
        deliveries,
      });
      done.current = true;
      clearRequestId();
      navigate(`/pedidos/enviados/${group}`, { replace: true });
    } catch (e) {
      handleError(e, lines);
    } finally {
      sending.current = false;
    }
  }

  function handleError(e: unknown, shown: CartLine[]) {
    const code = e instanceof RpcError ? e.code : UNKNOWN;
    if (MAYBE_SENT.includes(code)) {
      // O useCreateCheckout já releu o carrinho. Vazio: o envio pode ter passado (o ecrã leva a
      // «Os meus pedidos»). Com outro preço: S02, antes de deixar enviar outra vez.
      const fresh = queryClient.getQueryData<CartLine[]>(cartKeys.all);
      if (fresh && fresh.length === 0) {
        setView({ kind: 'emptyAfterSend' });
        return;
      }
      const changed = priceChange(shown, fresh);
      if (changed) {
        showPriceChanged(changed.productName);
        return;
      }
      // Pode ter passado: o mesmo `request_id` na próxima tentativa devolve o mesmo grupo.
      setFormError(e instanceof Error && e.message ? e.message : MESSAGES.generic);
      return;
    }
    // Um erro de negócio: a base não criou nada, o próximo envio é outro pedido.
    freshRequestId();
    if (e instanceof CheckoutFailure) {
      // O useCreateCheckout já releu o carrinho (onSettled) antes de a promessa falhar.
      const fresh = queryClient.getQueryData<CartLine[]>(cartKeys.all);
      setView({ kind: 'product', code: e.code, productName: productName(e, shown, fresh) });
      return;
    }
    if (code === 'CART_EMPTY') {
      clearRequestId();
      setView({ kind: 'emptyAfterSend' });
      return;
    }
    if (code === 'INVALID_TIME') {
      // Volta a oferecer as horas a partir de agora, com «O mais cedo possível» escolhido.
      setNow(new Date());
      setDrafts((all) => {
        const next: Record<string, DeliveryDraft> = {};
        for (const g of groups)
          next[g.storeId] = { ...draftOf(g.storeId), preferredAt: null, customTime: null };
        return { ...all, ...next };
      });
      setFormError(MESSAGES.invalidTime);
      return;
    }
    setFormError(e instanceof Error && e.message ? e.message : MESSAGES.generic);
  }

  const back = (
    <Link
      to="/carrinho"
      aria-label="Voltar ao carrinho"
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-surface text-ink',
        'touch-manipulation [-webkit-tap-highlight-color:transparent] active:bg-brand-tint',
        focusRing,
      )}
    >
      <ChevronLeft aria-hidden="true" className="size-6" />
    </Link>
  );
  const header = (
    <AppHeader
      start={back}
      title="Entrega"
      actions={
        <span className="font-body text-small font-medium text-ink-muted">Passo 2 de 2</span>
      }
    />
  );

  // O carrinho relido ficou vazio depois de uma tentativa: o envio pode ter passado. (Depois do
  // sucesso, `done` evita mostrá-lo no instante antes de ir para o C09.)
  const emptyNow = cart.isSuccess && cart.data.length === 0;
  const sentMaybe =
    view.kind === 'emptyAfterSend' ||
    (emptyNow && attempted.current && !done.current && !checkout.isPending);
  // Nunca fica um `request_id` guardado para um carrinho que já não existe.
  useEffect(() => {
    if (sentMaybe) clearRequestId();
  }, [sentMaybe]);

  if (view.kind === 'product') {
    // S02: só o «Voltar», como no canvas.
    return (
      <PageShell header={<AppHeader start={back} />} className="justify-center gap-5">
        <CheckoutError code={view.code} productName={view.productName} />
      </PageShell>
    );
  }

  if (sentMaybe) {
    return (
      <PageShell header={header} className="justify-center gap-5">
        <SentMaybe />
      </PageShell>
    );
  }
  if (emptyNow && !checkout.isPending && !done.current) return <Navigate to="/carrinho" replace />;
  if (snapshot === null && cart.isSuccess && cart.data.some((l) => lineProblem(l) !== null)) {
    return <Navigate to="/carrinho" replace />;
  }

  const pending = checkout.isPending;
  const footer =
    groups.length > 0 ? (
      <div className="flex flex-col gap-2.5 border-t-2 border-ink bg-surface px-5 pt-3.5 pb-[max(--spacing(4.5),env(safe-area-inset-bottom))]">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 font-body text-[14px] leading-5"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-danger" />
            <p className="m-0">{formError}</p>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-body text-caption font-medium text-ink-muted">
            Total · {ordersLabel(groups.length)}
          </span>
          <span className="font-display text-title font-bold">
            {formatTotalKz(cartTotal(groups))}
          </span>
        </div>
        <Button type="submit" form={formId} className="w-full" loading={pending}>
          {pending ? 'A enviar…' : `Enviar ${ordersLabel(groups.length)}`}
        </Button>
      </div>
    ) : undefined;

  return (
    <PageShell header={header} footer={footer} className="gap-5.5">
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
      {groups.length > 0 && (
        <form
          id={formId}
          ref={formRef}
          noValidate
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-5.5"
        >
          <p className="m-0 font-body text-body-lg">
            Diz a cada vendedor onde te encontrar. O vendedor confirma o local ou propõe outro.
          </p>
          {groups.map((g) => (
            <StoreDelivery
              key={g.storeId}
              group={g}
              draft={draftOf(g.storeId)}
              errors={errors[g.storeId] ?? {}}
              now={now}
              onChange={(d) => setDrafts((all) => ({ ...all, [g.storeId]: d }))}
            />
          ))}
          <p className="m-0 font-body text-small font-medium text-ink-muted">
            O vendedor só vê estes dados depois de receber o teu pedido. O teu telefone só é
            partilhado quando ele aceitar.
          </p>
        </form>
      )}
    </PageShell>
  );
}
