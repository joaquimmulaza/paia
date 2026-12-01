// Ecrãs C11–C13 · Pedido (comprador), conforme o estado: aceite com a contraproposta (C11, C11b,
// C11c), entregue (C12) e rejeitado ou cancelado (C13). As transições passam pelas funções do
// servidor; um INVALID_TRANSITION ou STALE_PROPOSAL relê o pedido e anuncia «Este pedido mudou.»
import { CircleAlert, Clock, MapPin } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { emptyDraft, type DeliveryDraft } from '@/features/cart/delivery';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { LoadError } from '@/features/catalog/components/LoadError';
import { NotFoundState } from '@/features/catalog/components/NotFoundState';
import { MESSAGES } from '@/lib/errors';
import { formatDayTime, formatKz } from '@/lib/format';
import { ReportButton } from '@/features/reports/ReportButton';
import { buyerActions } from '@/features/reviews/order-actions';
import { ratingText, reviewUntil } from '@/features/reviews/text';
import { RpcError } from '@/lib/rpc';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { CancelOrderSheet } from './components/CancelOrderSheet';
import { ContactCard } from './components/ContactCard';
import { LocationOffer, OfferActions, OfferLine } from './components/LocationOffer';
import { OrderHistory } from './components/OrderHistory';
import { OrderStatusCard } from './components/OrderStatusCard';
import { OrderSteps } from './components/OrderSteps';
import { ProposeLocationSheet } from './components/ProposeLocationSheet';
import { locationSummary, STATUS_TAG } from './labels';
import {
  buyerStatusText,
  canCancel,
  closedReason,
  counterTimePassed,
  hasContacts,
  isClosed,
  isSellerCounter,
  placeWithTime,
  whenText,
} from './order-text';
import {
  useAgreeLocation,
  useCancelOrderAsBuyer,
  useConfirmReceived,
  useMyOrder,
  useOrderContacts,
  orderKeys,
  useProposeLocation,
} from './queries';
import type { DeliveryProposal, OrderDetail, OrderReview, ProposalInput } from './types';

const CHANGED = new Set(['INVALID_TRANSITION', 'STALE_PROPOSAL']);

/** Outra pessoa mexeu primeiro: o pedido já foi relido (as mutações invalidam `['orders']`). */
function orderChanged(e: unknown): boolean {
  return e instanceof RpcError && CHANGED.has(e.code);
}

function errorText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : MESSAGES.generic;
}

/**
 * Um aviso fica preso à versão do pedido (estado e última proposta) em que foi dado: quando o
 * pedido muda por outra via, o aviso deixa de se mostrar.
 */
type Notice = { kind: 'status' | 'alert'; text: string; version: string } | null;

const versionOf = (o: Pick<OrderDetail, 'status' | 'lastProposalId'>) =>
  `${o.status}:${o.lastProposalId ?? ''}`;

const kicker = 'm-0 font-display text-label font-bold tracking-[0.08em] uppercase';

export function OrderPage() {
  const { codigo = '' } = useParams();
  const query = useMyOrder(codigo);
  const order = query.data;
  const notFound = query.isSuccess && order === null;
  useDocumentTitle(order ? `Pedido #${order.code}` : notFound ? 'Não encontrado' : 'Pedido');

  return (
    <PageShell
      header={
        <AppHeader
          back="/pedidos"
          backLabel="Voltar aos pedidos"
          title={order ? `Pedido #${order.code}` : 'Pedido'}
        />
      }
      className="gap-5"
    >
      {query.isPending && (
        <CatalogSkeleton
          variant="section"
          label="A carregar o pedido…"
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
      {notFound && <NotFoundState text="Este pedido não existe ou não é teu." />}
      {order && <OrderView order={order} queryCode={codigo} />}
    </PageShell>
  );
}

/** A última proposta do comprador (o que ele «tinha pedido» antes da contraproposta). */
function lastBuyerProposal(order: OrderDetail): DeliveryProposal | undefined {
  return [...order.proposals].reverse().find((p) => p.byRole === 'buyer');
}

/**
 * A folha C11b começa com o último local que o comprador pediu, ou com o local combinado ao
 * mudá-lo (nunca «Combinar»).
 */
function proposalDraft(order: OrderDetail, fromAgreed: boolean): DeliveryDraft {
  const last = fromAgreed ? order.delivery : lastBuyerProposal(order);
  if (!last || last.mode === 'arrange') return emptyDraft();
  return {
    ...emptyDraft(),
    mode: last.mode,
    building: last.building,
    room: last.room,
    meetingPoint: last.meetingPoint,
  };
}

function OrderView({ order, queryCode }: { order: OrderDetail; queryCode: string }) {
  const now = useNow(30_000);
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNoticeState] = useState<Notice>(null);
  const [sheet, setSheetState] = useState<'propose' | 'change' | 'cancel' | null>(null);
  const version = versionOf(order);
  const shown = notice && notice.version === version ? notice : null;

  /** O aviso fica preso ao pedido já relido (a mutação espera a releitura antes de acabar). */
  function setNotice(kind: 'status' | 'alert', text: string) {
    const fresh = queryClient.getQueryData<OrderDetail | null>(orderKeys.myOrder(queryCode));
    setNoticeState({ kind, text, version: fresh ? versionOf(fresh) : version });
  }

  function setSheet(next: 'propose' | 'change' | 'cancel' | null) {
    if (next) setNoticeState(null);
    setSheetState(next);
  }
  // Depois de uma ação feita numa folha, o foco vai para o estado, não para quem a abriu.
  const focusStateOnClose = useRef(false);

  const agree = useAgreeLocation();
  const propose = useProposeLocation();
  const cancel = useCancelOrderAsBuyer();
  const confirm = useConfirmReceived();
  const contacts = useOrderContacts(order.id, { enabled: hasContacts(order.status) });

  const focusState = () => headingRef.current?.focus();
  const tag = STATUS_TAG[order.status];
  const closed = isClosed(order.status);
  const actions = buyerActions(order, now);
  const counter = isSellerCounter(order);
  const timePassed = counterTimePassed(order, now);
  const current = placeWithTime(order.delivery, order.delivery.preferredAt, now);

  /** «Aceitar» e «Confirmar que recebi»: o resultado é anunciado e o foco vai para o estado. */
  async function act(run: () => Promise<void>, onTime?: string) {
    // Limpa primeiro: o mesmo texto duas vezes seguidas volta a ser anunciado.
    setNoticeState(null);
    try {
      await run();
      focusState();
    } catch (e) {
      if (orderChanged(e)) {
        setNotice('status', MESSAGES.orderChanged);
        focusState();
      } else if (onTime && e instanceof RpcError && e.code === 'INVALID_TIME') {
        setNotice('alert', onTime);
      } else {
        setNotice('alert', errorText(e));
      }
    }
  }

  /** Numa folha: fecha com o sucesso ou com o pedido mudado; os outros erros ficam na folha. */
  async function fromSheet(run: () => Promise<void>) {
    setNoticeState(null);
    try {
      await run();
    } catch (e) {
      if (!orderChanged(e)) throw e;
      setNotice('status', MESSAGES.orderChanged);
    }
    focusStateOnClose.current = true;
    setSheet(null);
  }

  function onSheetCloseFocus(event: Event) {
    if (!focusStateOnClose.current) return;
    focusStateOnClose.current = false;
    event.preventDefault();
    focusState();
  }

  const lastBuyer = lastBuyerProposal(order);
  const sellerMessage = counter
    ? order.proposals.find((p) => p.id === order.lastProposalId)?.message
    : null;

  let offer: ReactNode = null;
  if (!closed && counter) {
    offer = (
      <LocationOffer
        variant="counter"
        title="Proposta do vendedor"
        icon={
          timePassed ? (
            <Clock aria-hidden="true" className="size-6" />
          ) : (
            <MapPin aria-hidden="true" className="size-6" />
          )
        }
        place={current}
      >
        {timePassed ? (
          <p className="m-0 flex items-start gap-1.5 font-body text-caption font-medium text-danger">
            <CircleAlert aria-hidden="true" className="size-[18px] shrink-0" />
            <span>{MESSAGES.timePassed}</span>
          </p>
        ) : (
          <>
            {lastBuyer && (
              <OfferLine>
                Tinhas pedido: {placeWithTime(lastBuyer, lastBuyer.timeAt, now)}
              </OfferLine>
            )}
            {sellerMessage && <OfferLine strong>«{sellerMessage}»</OfferLine>}
          </>
        )}
        <OfferActions>
          {!timePassed && (
            <Button
              size="sm"
              loading={agree.isPending}
              onClick={() =>
                void act(
                  () =>
                    agree.mutateAsync({
                      orderId: order.id,
                      expectedProposalId: order.lastProposalId ?? 0,
                    }),
                  MESSAGES.timePassed,
                )
              }
            >
              Aceitar
            </Button>
          )}
          <Button
            size="sm"
            variant={timePassed ? 'primary' : 'secondary'}
            disabled={agree.isPending}
            onClick={() => setSheet('propose')}
          >
            Propor outro
          </Button>
        </OfferActions>
      </LocationOffer>
    );
  } else if (!closed && order.agreementStatus === 'agreed') {
    offer = (
      <LocationOffer
        variant="agreed"
        title="Local combinado"
        place={locationSummary(order.delivery)}
      >
        <OfferLine>{whenText(order.delivery.preferredAt, now)}</OfferLine>
        {order.status === 'accepted' && (
          // O local combinado só muda em «Aceite» e reabre a negociação (regra 8).
          <OfferActions>
            <Button size="sm" variant="secondary" onClick={() => setSheet('change')}>
              Mudar o local
            </Button>
          </OfferActions>
        )}
      </LocationOffer>
    );
  } else if (!closed) {
    const pending = order.status === 'pending_seller';
    offer = (
      <LocationOffer
        variant="waiting"
        title={pending ? 'Local pedido' : 'A tua proposta'}
        place={locationSummary(order.delivery)}
      >
        <OfferLine>
          {pending
            ? whenText(order.delivery.preferredAt, now)
            : `${whenText(order.delivery.preferredAt, now)}. À espera da confirmação do vendedor.`}
        </OfferLine>
      </LocationOffer>
    );
  }

  return (
    <>
      <OrderStatusCard
        kicker={order.store.name}
        word={tag.label}
        text={buyerStatusText(order, now)}
        closed={closed}
        tag={tag}
        reason={closedReason(order)}
        headingRef={headingRef}
      >
        {!closed && <OrderSteps status={order.status} />}
      </OrderStatusCard>

      {/* Sempre presente: só o texto muda, para o leitor de ecrã o anunciar sempre. */}
      <div role="status">
        {shown?.kind === 'status' && (
          <p className="m-0 rounded-md border-2 border-ink bg-info-tint px-3.5 py-3 font-body text-[14px] leading-5 text-ink">
            {shown.text}
          </p>
        )}
      </div>
      {shown?.kind === 'alert' && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-danger-tint px-3.5 py-3 font-body text-body text-ink"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-danger" />
          <p className="m-0">{shown.text}</p>
        </div>
      )}

      {order.status === 'delivered' && (
        <div className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-warning-tint px-3.5 py-3 font-body text-[14px] leading-5 text-ink">
          <Clock aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
          <span>Se não confirmares, o pedido fica concluído automaticamente daqui a 2 dias.</span>
        </div>
      )}

      {offer}

      {hasContacts(order.status) && contacts.data && (
        <ContactCard
          title="Contacto do vendedor"
          name={contacts.data.firstName}
          phone={contacts.data.phone}
          note="Partilhado porque o pedido foi aceite. Só serve para este pedido."
        />
      )}
      {hasContacts(order.status) && contacts.isError && (
        <LoadError
          error={contacts.error}
          retrying={contacts.isFetching}
          onRetry={() => void contacts.refetch()}
        />
      )}

      <Summary order={order} closed={closed} />

      <OrderHistory events={order.events} now={now} />

      {canCancel(order.status) && (
        <div className="flex flex-col gap-2.5">
          <Button variant="danger" className="w-full" onClick={() => setSheet('cancel')}>
            Cancelar pedido
          </Button>
          <p className="m-0 font-body text-small font-medium text-ink-muted">
            Podes cancelar até à entrega. O stock volta para a loja.
          </p>
        </div>
      )}

      {order.status === 'delivered' && (
        <>
          <div className="flex flex-col gap-3.5">
            <Button
              className="w-full"
              loading={confirm.isPending}
              onClick={() => void act(() => confirm.mutateAsync(order.id))}
            >
              Confirmar que recebi
            </Button>
            <ReportButton
              audience="order_buyer"
              kind="order"
              id={order.id}
              label="Tive um problema"
              target={`Pedido #${order.code} · ${order.store.name}`}
              variant="secondary"
            />
          </div>
          <p className="m-0 font-body text-small font-medium text-ink-muted">
            Depois de confirmares, podes avaliar a loja. Um pedido entregue já não pode ser
            cancelado.
          </p>
        </>
      )}

      {order.status === 'completed' && (
        <div className="flex flex-col gap-3.5">
          {actions.canReview && order.reviewDeadline && (
            <ReviewInvite order={order} deadline={order.reviewDeadline} />
          )}
          {order.review && <MyReview review={order.review} now={now} />}
          {!actions.canReview && !actions.canReport && !order.review && (
            <p className="m-0 rounded-md border-2 border-ink bg-info-tint px-3.5 py-3 font-body text-[14px] leading-5 text-ink">
              Já não dá para avaliar nem denunciar este pedido: passaram mais de 30 dias.
            </p>
          )}
          {actions.canReport && <ProblemButton order={order} />}
          <Button asChild variant="secondary" className="w-full">
            <Link to={`/loja/${order.store.slug}`}>Ver a loja</Link>
          </Button>
        </div>
      )}

      {closed && (
        <div className="flex flex-col gap-3.5">
          {actions.canReport && <ProblemButton order={order} />}
          <Button asChild className="w-full">
            <Link to="/explorar">Procurar outro produto</Link>
          </Button>
          <Button asChild variant="secondary" className="w-full">
            <Link to={`/loja/${order.store.slug}`}>Ver a loja</Link>
          </Button>
        </div>
      )}

      <ProposeLocationSheet
        open={sheet === 'propose' || sheet === 'change'}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
        {...(sheet === 'change'
          ? {
              title: 'Mudar o local',
              description: `Combinado: ${locationSummary(order.delivery)} · ${whenText(order.delivery.preferredAt, now)}. Se propuseres outro, o vendedor tem de aceitar antes de preparar a entrega.`,
              initial: proposalDraft(order, true),
            }
          : {
              title: 'Propor outro local',
              description: `O vendedor propôs: ${current}. Diz onde e quando te dá jeito.`,
              initial: proposalDraft(order, false),
              footnote: 'O vendedor confirma ou propõe outro. O pedido continua aceite.',
            })}
        onSubmit={(proposal: ProposalInput) =>
          fromSheet(() => propose.mutateAsync({ orderId: order.id, proposal }))
        }
        onCloseAutoFocus={onSheetCloseFocus}
      />
      <CancelOrderSheet
        open={sheet === 'cancel'}
        onOpenChange={(open) => setSheet(open ? 'cancel' : null)}
        storeName={order.store.name}
        onConfirm={(reason) => fromSheet(() => cancel.mutateAsync({ orderId: order.id, reason }))}
        onCloseAutoFocus={onSheetCloseFocus}
      />
    </>
  );
}

/** «Tive um problema» (C12b): a denúncia vai para a equipa do PAIÁ; o pedido não muda. */
function ProblemButton({ order }: { order: OrderDetail }) {
  return (
    <ReportButton
      audience="order_buyer"
      kind="order"
      id={order.id}
      label="Tive um problema"
      target={`Pedido #${order.code} · ${order.store.name}`}
      variant="secondary"
    />
  );
}

/** C14: o convite a avaliar, até 30 dias depois da conclusão. */
function ReviewInvite({ order, deadline }: { order: OrderDetail; deadline: string }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2.5 rounded-lg border-2 border-ink bg-surface p-4 text-ink shadow-hard"
    >
      <h2 id={id} className="m-0 font-display text-title font-bold">
        Como correu?
      </h2>
      <p className="m-0 font-body text-caption font-medium">
        Avalia a {order.store.name}. Ajuda os outros a escolher.
      </p>
      <Button asChild className="w-full">
        <Link to={`/pedidos/${order.code}/avaliar`}>Avaliar esta compra</Link>
      </Button>
      <p className="m-0 font-body text-small font-medium text-ink-muted">{reviewUntil(deadline)}</p>
    </section>
  );
}

/** C14: a avaliação já feita. Não se edita nem se apaga. */
function MyReview({ review, now }: { review: OrderReview; now: Date }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className={kicker}>
          A tua avaliação
        </h2>
        <span className="font-body text-small font-medium text-ink-muted">
          {formatDayTime(review.createdAt, now)}
        </span>
      </div>
      <strong className="font-display text-body font-bold">{ratingText(review.rating)}</strong>
      {review.comment && (
        <p className="m-0 font-body text-body wrap-break-word whitespace-pre-line">
          {review.comment}
        </p>
      )}
      <p className="m-0 font-body text-small font-medium text-ink-muted">
        Aparece na página da loja, sem o teu nome.
      </p>
    </section>
  );
}

/** s-ticket: o resumo (em curso) ou «O que tinhas pedido» (C13, com o local e sem o total). */
function Summary({ order, closed }: { order: OrderDetail; closed: boolean }) {
  const title = closed ? 'O que tinhas pedido' : 'Resumo';
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
    >
      <h2 className={kicker}>{title}</h2>
      {order.items.map((i) => (
        <div key={i.productId} className="flex justify-between gap-3 font-body text-body">
          <span className="min-w-0 wrap-break-word">
            {i.quantity} × {i.productName}
          </span>
          <span className="whitespace-nowrap">{formatKz(i.unitPriceKz * i.quantity)}</span>
        </div>
      ))}
      <span aria-hidden="true" className="my-1 border-t-2 border-dashed border-ink" />
      {closed ? (
        <span className="font-body text-caption font-medium text-ink-muted">
          {locationSummary(order.delivery)}
        </span>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <strong className="font-body text-body font-bold">Total</strong>
            <span className="font-display text-price font-bold whitespace-nowrap">
              {formatKz(order.totalKz)}
            </span>
          </div>
          <p className="m-0 font-body text-small font-medium text-ink-muted">
            Pagamento combinado diretamente com o vendedor.
          </p>
        </>
      )}
    </section>
  );
}
