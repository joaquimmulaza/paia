// Ecrãs V08 · Pedido novo (aceitar, propor outro local ou rejeitar) e V09 · Pedido em curso
// (pronto, entregue, local proposto pelo comprador na V09c, cancelar na entrega na V09b), conforme
// o estado. As transições passam pelas funções do servidor; um INVALID_TRANSITION ou um
// STALE_PROPOSAL relê o pedido e anuncia «Este pedido mudou.»; uma loja que deixou de estar
// aprovada (STORE_NOT_APPROVED) mostra o texto do F2.
import { ReportButton } from '@/features/reports/ReportButton';
import { OrderReviewCard } from '@/features/reviews/OrderReviewCard';
import { sellerCanReport } from '@/features/reviews/order-actions';
import { CircleAlert, Clock, Info, MapPin } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { AppHeader } from '@/components/paia/AppHeader';
import { PageShell } from '@/components/paia/PageShell';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DeliveryFields, type ModeOption } from '@/features/cart/components/DeliveryFields';
import {
  emptyDraft,
  toProposalInput,
  validateDraft,
  type DeliveryDraft,
  type DeliveryErrors,
} from '@/features/cart/delivery';
import { CatalogSkeleton } from '@/features/catalog/components/CatalogSkeleton';
import { LoadError } from '@/features/catalog/components/LoadError';
import { NotFoundState } from '@/features/catalog/components/NotFoundState';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { ContactCard } from '@/features/orders/components/ContactCard';
import { LocationOffer, OfferActions, OfferLine } from '@/features/orders/components/LocationOffer';
import { OrderStatusCard } from '@/features/orders/components/OrderStatusCard';
import { OrderSteps } from '@/features/orders/components/OrderSteps';
import { ProposeLocationSheet } from '@/features/orders/components/ProposeLocationSheet';
import { locationSummary, STATUS_TAG } from '@/features/orders/labels';
import { hasContacts, isClosed, placeWithTime, whenText } from '@/features/orders/order-text';
import {
  orderKeys,
  useAcceptOrder,
  useCancelOrderAsSeller,
  useConfirmLocation,
  useMarkDelivered,
  useMarkReady,
  useOrderContacts,
  useProposeLocation,
  useRejectOrder,
  useStoreOrder,
} from '@/features/orders/queries';
import type {
  DeliveryProposal,
  Location,
  OrderDetail,
  ProposalInput,
} from '@/features/orders/types';
import { isPast } from '@/lib/delivery-time';
import { MESSAGES } from '@/lib/errors';
import { formatDayTime, formatKz } from '@/lib/format';
import { RpcError } from '@/lib/rpc';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { BackLink } from '../components/seller-ui';
import { RejectOrderSheet } from './components/RejectOrderSheet';
import { SellerCancelSheet } from './components/SellerCancelSheet';
import { SELLER_STEPS, sellerClosedReason, sellerStatusText } from './seller-order-text';

/** As modalidades que o vendedor propõe: nunca «Combinar» (regra do servidor). */
const SELLER_MODES: ReadonlyArray<ModeOption> = [
  { value: 'classroom', title: 'Entrega na sala', description: 'Levas à sala do comprador.' },
  {
    value: 'meeting_point',
    title: 'Ponto de encontro',
    description: 'Escreves onde se encontram.',
  },
];

const CHANGED = new Set(['INVALID_TRANSITION', 'STALE_PROPOSAL']);
const orderChanged = (e: unknown) => e instanceof RpcError && CHANGED.has(e.code);

/** Os textos de erro do vendedor: a loja suspensa usa o texto do F2 (Ruling 223). */
function errorText(e: unknown): string {
  if (e instanceof RpcError && e.code === 'STORE_NOT_APPROVED') return MESSAGES.storeNotApproved;
  return e instanceof Error && e.message ? e.message : MESSAGES.generic;
}

type Notice = { kind: 'status' | 'alert'; text: string; version: string } | null;
const versionOf = (o: Pick<OrderDetail, 'status' | 'lastProposalId'>) =>
  `${o.status}:${o.lastProposalId ?? ''}`;

const kicker = 'm-0 font-display text-label font-bold tracking-[0.08em] uppercase';
const smallClass = 'm-0 font-body text-small font-medium text-ink-muted';

/** O rascunho da proposta começa no local atual (nunca «Combinar»), sem hora. */
function draftFrom(l: Location): DeliveryDraft {
  if (l.mode === 'arrange') return emptyDraft();
  return {
    ...emptyDraft(),
    mode: l.mode,
    building: l.building,
    room: l.room,
    meetingPoint: l.meetingPoint,
  };
}

function proposalById(order: OrderDetail, id: number | null): DeliveryProposal | undefined {
  return id === null ? undefined : order.proposals.find((p) => p.id === id);
}

export function StoreOrderPage() {
  const { codigo = '' } = useParams();
  const query = useStoreOrder(codigo);
  const order = query.data;
  const notFound = query.isSuccess && order === null;
  useDocumentTitle(order ? `Pedido #${order.code}` : notFound ? 'Não encontrado' : 'Pedido');
  const tag = order ? STATUS_TAG[order.status] : null;

  return (
    <PageShell
      nav="perfil"
      header={
        <AppHeader
          start={<BackLink to="/vender/pedidos" label="Voltar aos pedidos" />}
          title={order ? `Pedido #${order.code}` : 'Pedido'}
          actions={
            order?.status === 'pending_seller' && tag ? (
              <span className={tagClass[tag.variant]}>{tag.label}</span>
            ) : undefined
          }
        />
      }
      className="gap-4.5"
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
      {notFound && <NotFoundState text="Este pedido não existe ou não é da tua loja." />}
      {order && <OrderView order={order} queryCode={codigo} />}
    </PageShell>
  );
}

function OrderView({ order, queryCode }: { order: OrderDetail; queryCode: string }) {
  const now = useNow(30_000);
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNoticeState] = useState<Notice>(null);
  const [sheet, setSheetState] = useState<'reject' | 'propose' | 'cancel' | null>(null);
  const focusStateOnClose = useRef(false);
  const version = versionOf(order);
  const shown = notice && notice.version === version ? notice : null;

  const reject = useRejectOrder();
  const propose = useProposeLocation();
  const cancel = useCancelOrderAsSeller();

  function setNotice(kind: 'status' | 'alert', text: string) {
    const fresh = queryClient.getQueryData<OrderDetail | null>(orderKeys.storeOrder(queryCode));
    setNoticeState({ kind, text, version: fresh ? versionOf(fresh) : version });
  }

  function setSheet(next: typeof sheet) {
    if (next) setNoticeState(null);
    setSheetState(next);
  }

  // O foco vai para o estado só depois de o React desenhar o pedido relido: a releitura pode
  // trocar o cabeçalho (por exemplo, de «Marta S. pediu» para «Aceite») e um foco dado antes
  // ficaria num elemento que sai do ecrã.
  const [focusFor, setFocusFor] = useState<string | null>(null);
  const focusState = () => {
    const fresh = queryClient.getQueryData<OrderDetail | null>(orderKeys.storeOrder(queryCode));
    setFocusFor(fresh ? versionOf(fresh) : version);
  };
  useEffect(() => {
    if (focusFor === null || focusFor !== version) return;
    setFocusFor(null);
    headingRef.current?.focus();
  }, [focusFor, version]);

  /** Uma ação na página: o resultado é anunciado e o foco vai para o estado. */
  async function act(run: () => Promise<void>) {
    setNoticeState(null);
    try {
      await run();
      focusState();
    } catch (e) {
      if (orderChanged(e)) {
        setNotice('status', MESSAGES.orderChanged);
        focusState();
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
      if (!orderChanged(e)) throw new Error(errorText(e));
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

  const name = order.buyerDisplayName;
  const pending = order.status === 'pending_seller';
  const closed = isClosed(order.status);
  const tag = STATUS_TAG[order.status];

  const notices = (
    <>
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
    </>
  );

  return (
    <>
      {/* Num sítio fixo, fora dos ramos «novo» e «em curso»: quando o pedido muda de ramo, a
          região é a mesma e o leitor de ecrã anuncia o texto novo. */}
      {notices}
      {pending ? (
        <NewOrder
          order={order}
          now={now}
          headingRef={headingRef}
          onAct={act}
          onReject={() => setSheet('reject')}
        />
      ) : (
        <>
          <OrderStatusCard
            kicker={`Pedido de ${name}`}
            word={tag.label}
            text={sellerStatusText(order)}
            closed={closed}
            tag={tag}
            reason={sellerClosedReason(order)}
            headingRef={headingRef}
          >
            {!closed && <OrderSteps status={order.status} labels={SELLER_STEPS} />}
          </OrderStatusCard>
          <ActiveOrder
            order={order}
            now={now}
            onAct={act}
            onPropose={() => setSheet('propose')}
            onCancel={() => setSheet('cancel')}
          />
          {order.review && (
            <OrderReviewCard title="Avaliação recebida" review={order.review} now={now} />
          )}
          {sellerCanReport(order, now) && (
            <ReportButton
              audience="order_seller"
              kind="order"
              id={order.id}
              label="Denunciar o comprador"
              target={`Pedido #${order.code} · ${name}`}
            />
          )}
        </>
      )}

      <RejectOrderSheet
        open={sheet === 'reject'}
        onOpenChange={(open) => setSheet(open ? 'reject' : null)}
        buyerName={name}
        onConfirm={(reason) => fromSheet(() => reject.mutateAsync({ orderId: order.id, reason }))}
        onCloseAutoFocus={onSheetCloseFocus}
      />
      <ProposeLocationSheet
        open={sheet === 'propose'}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
        title={order.agreementStatus === 'agreed' ? 'Mudar o local' : 'Propor outro local'}
        description={`Agora: ${placeWithTime(order.delivery, order.delivery.preferredAt, now)}. ${name} aceita ou propõe outro.`}
        initial={draftFrom(order.delivery)}
        legend="Onde propões?"
        modes={SELLER_MODES}
        onSubmit={(proposal: ProposalInput) =>
          fromSheet(() => propose.mutateAsync({ orderId: order.id, proposal }))
        }
        onCloseAutoFocus={onSheetCloseFocus}
      />
      <SellerCancelSheet
        open={sheet === 'cancel'}
        onOpenChange={(open) => setSheet(open ? 'cancel' : null)}
        buyerName={name}
        onConfirm={(reasonCode, reasonText) =>
          fromSheet(() => cancel.mutateAsync({ orderId: order.id, reasonCode, reasonText }))
        }
        onCloseAutoFocus={onSheetCloseFocus}
      />
    </>
  );
}

// --- V08 · Pedido novo ------------------------------------------------------------------

type Choice = 'confirm' | 'propose';

function NewOrder({
  order,
  now,
  headingRef,
  onAct,
  onReject,
}: {
  order: OrderDetail;
  now: Date;
  headingRef: React.Ref<HTMLHeadingElement>;
  onAct: (run: () => Promise<void>) => Promise<void>;
  onReject: () => void;
}) {
  const id = useId();
  const accept = useAcceptOrder();
  const name = order.buyerDisplayName;
  const timePassed = isPast(order.delivery.preferredAt, now);
  // Com «Combinar com o vendedor» ou com a hora já passada, só se aceita propondo outro.
  const canConfirm = order.delivery.mode !== 'arrange' && !timePassed;
  const [choice, setChoice] = useState<Choice>(canConfirm ? 'confirm' : 'propose');
  const [draft, setDraft] = useState<DeliveryDraft>(() => draftFrom(order.delivery));
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const proposing = !canConfirm || choice === 'propose';
  const expectedProposalId = order.lastProposalId ?? undefined;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (accept.isPending) return;
    if (!proposing && expectedProposalId !== undefined) {
      void onAct(() =>
        accept.mutateAsync({ orderId: order.id, input: { confirm: true, expectedProposalId } }),
      );
      return;
    }
    const at = new Date();
    const found = validateDraft(draft, at);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // Depois de o React mostrar os erros, o foco vai para o primeiro campo inválido.
      queueMicrotask(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const proposal = toProposalInput(draft, at);
    void onAct(() =>
      accept.mutateAsync({
        orderId: order.id,
        input: { confirm: false, proposal, expectedProposalId },
      }),
    );
  }

  return (
    <>
      <section
        aria-labelledby={`${id}-items`}
        className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={`${id}-items`} ref={headingRef} tabIndex={-1} className={kicker}>
            {name} pediu
          </h2>
          <span className={smallClass}>{formatDayTime(order.createdAt, now)}</span>
        </div>
        <Lines order={order} />
        <p className={smallClass}>O stock já está reservado. Volta à loja se rejeitares.</p>
      </section>

      <section
        aria-labelledby={`${id}-where`}
        className="flex flex-col gap-2.5 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
      >
        <h2 id={`${id}-where`} className={kicker}>
          Onde e quando {name} prefere
        </h2>
        <p className="m-0 font-display text-[20px] leading-6 font-bold wrap-break-word">
          {locationSummary(order.delivery)}
        </p>
        <p className="m-0 font-body text-caption font-medium text-ink-muted wrap-break-word">
          {[
            whenText(order.delivery.preferredAt, now),
            order.delivery.notes ? `«${order.delivery.notes}»` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {timePassed && (
          <p className="m-0 flex items-start gap-1.5 font-body text-caption font-medium text-danger">
            <CircleAlert aria-hidden="true" className="size-[18px] shrink-0" />
            <span>{MESSAGES.timePassed}</span>
          </p>
        )}
      </section>

      <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <p
            id={`${id}-choice`}
            className="m-0 font-display text-label font-bold text-ink uppercase"
          >
            O local serve?
          </p>
          <RadioGroup
            aria-labelledby={`${id}-choice`}
            value={proposing ? 'propose' : 'confirm'}
            onValueChange={(v) => setChoice(v as Choice)}
          >
            {canConfirm && (
              <RadioGroupItem
                variant="card"
                value="confirm"
                title="Sim, confirmo este local"
                description="Fica combinado assim que aceitares."
              />
            )}
            <RadioGroupItem
              variant="card"
              value="propose"
              title={canConfirm ? 'Proponho outro' : 'Proponho outra hora ou local'}
              description={`${name} aceita ou propõe outro.`}
            />
          </RadioGroup>
        </div>

        {proposing && (
          <DeliveryFields
            withMessage
            value={draft}
            onChange={setDraft}
            errors={errors}
            now={now}
            legend="Onde propões?"
            modes={SELLER_MODES}
          />
        )}

        <p className={smallClass}>
          Ao aceitares, tu e {name} passam a ver o telefone um do outro, só para este pedido.
        </p>
        <div className="flex flex-col gap-3.5">
          <Button type="submit" className="w-full" loading={accept.isPending}>
            {proposing ? 'Aceitar e propor local' : 'Aceitar pedido'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            disabled={accept.isPending}
            onClick={onReject}
          >
            Rejeitar pedido
          </Button>
        </div>
        <p className={cn(smallClass, '-mt-1.5')}>
          Ao rejeitar, podes dizer porquê (opcional). {name} recebe um aviso.
        </p>
      </form>
    </>
  );
}

/** As linhas do pedido e o total a receber (s-ticket). */
function Lines({ order }: { order: OrderDetail }) {
  return (
    <>
      {order.items.map((i) => (
        <div key={i.productId} className="flex justify-between gap-3 font-body text-body">
          <span className="min-w-0 wrap-break-word">
            {i.quantity} × {i.productName}
          </span>
          <span className="whitespace-nowrap">{formatKz(i.unitPriceKz * i.quantity)}</span>
        </div>
      ))}
      <span aria-hidden="true" className="my-1 border-t-2 border-dashed border-ink" />
      <div className="flex items-baseline justify-between gap-3">
        <strong className="font-body text-body font-bold">Total a receber</strong>
        <span className="font-display text-price font-bold whitespace-nowrap">
          {formatKz(order.totalKz)}
        </span>
      </div>
    </>
  );
}

// --- V09 · Pedido em curso --------------------------------------------------------------

function ActiveOrder({
  order,
  now,
  onAct,
  onPropose,
  onCancel,
}: {
  order: OrderDetail;
  now: Date;
  onAct: (run: () => Promise<void>) => Promise<void>;
  onPropose: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const ready = useMarkReady();
  const delivered = useMarkDelivered();
  const confirmLoc = useConfirmLocation();
  const contacts = useOrderContacts(order.id, { enabled: hasContacts(order.status) });
  const name = order.buyerDisplayName;
  const accepted = order.status === 'accepted';
  const agreed = order.agreementStatus === 'agreed';
  const closed = isClosed(order.status);
  const current = placeWithTime(order.delivery, order.delivery.preferredAt, now);

  let offer: ReactNode = null;
  if (accepted && order.agreementStatus === 'buyer_proposed') {
    const last = proposalById(order, order.lastProposalId);
    const before = order.proposals.filter((p) => p.id !== order.lastProposalId).at(-1);
    const timePassed = isPast(order.delivery.preferredAt, now);
    offer = (
      <LocationOffer
        variant="counter"
        title={`Proposta de ${name}`}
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
          before && <OfferLine>Antes: {placeWithTime(before, before.timeAt, now)}</OfferLine>
        )}
        {last?.message && <OfferLine strong>«{last.message}»</OfferLine>}
        <OfferActions>
          {!timePassed && (
            <Button
              size="sm"
              loading={confirmLoc.isPending}
              onClick={() =>
                void onAct(() =>
                  confirmLoc.mutateAsync({
                    orderId: order.id,
                    expectedProposalId: order.lastProposalId ?? 0,
                  }),
                )
              }
            >
              Confirmar local
            </Button>
          )}
          <Button
            size="sm"
            variant={timePassed ? 'primary' : 'secondary'}
            disabled={confirmLoc.isPending}
            onClick={onPropose}
          >
            Propor outro
          </Button>
        </OfferActions>
      </LocationOffer>
    );
  } else if (accepted && order.agreementStatus === 'seller_counter') {
    offer = (
      <LocationOffer variant="waiting" title="A tua proposta" place={current}>
        <OfferLine>À espera da resposta de {name}.</OfferLine>
      </LocationOffer>
    );
  } else if (!closed && agreed) {
    offer = (
      <LocationOffer
        variant="agreed"
        title="Local combinado"
        place={order.delivery.preferredAt ? current : locationSummary(order.delivery)}
      >
        {/* Como no V09: o que foi pedido e o total a receber, no cartão do local. */}
        <OfferLine>
          {order.delivery.preferredAt ? '' : `${whenText(null, now)} · `}
          {order.items.map((i) => `${i.quantity} × ${i.productName}`).join(', ')} ·{' '}
          {formatKz(order.totalKz)} a receber
        </OfferLine>
        {accepted && (
          <OfferActions>
            <Button size="sm" variant="secondary" onClick={onPropose}>
              Mudar o local
            </Button>
          </OfferActions>
        )}
      </LocationOffer>
    );
  }

  return (
    <>
      {offer}

      {hasContacts(order.status) && contacts.data && (
        <ContactCard
          title="Contacto do comprador"
          name={contacts.data.firstName}
          phone={contacts.data.phone}
          note="Partilhado porque aceitaste o pedido. Só serve para este pedido."
        />
      )}
      {hasContacts(order.status) && contacts.isError && (
        <LoadError
          error={contacts.error}
          retrying={contacts.isFetching}
          onRetry={() => void contacts.refetch()}
        />
      )}

      {/* Com o local combinado, os itens já vão no cartão do local (V09). */}
      {(closed || !agreed) && (
        <section
          aria-labelledby={`${id}-items`}
          className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-surface p-4 text-ink"
        >
          <h2 id={`${id}-items`} className={kicker}>
            {closed ? 'O que foi pedido' : 'Resumo'}
          </h2>
          <Lines order={order} />
        </section>
      )}

      {accepted && (
        <div className="flex flex-col gap-2">
          <Button
            className="w-full"
            disabled={!agreed}
            aria-describedby={agreed ? undefined : `${id}-ready`}
            loading={ready.isPending}
            onClick={() => void onAct(() => ready.mutateAsync(order.id))}
          >
            Marcar como pronto
          </Button>
          {!agreed && (
            <p id={`${id}-ready`} className={smallClass}>
              Fica disponível quando o local estiver combinado.
            </p>
          )}
        </div>
      )}
      {order.status === 'ready_for_handover' && (
        <Button
          className="w-full"
          loading={delivered.isPending}
          onClick={() => void onAct(() => delivered.mutateAsync(order.id))}
        >
          Marcar como entregue
        </Button>
      )}
      {(accepted || order.status === 'ready_for_handover') && (
        <div className="flex items-start gap-2.5 rounded-md border-2 border-ink bg-info-tint px-3.5 py-3 font-body text-[14px] leading-5 text-ink">
          <Info aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
          <span>
            Depois de entregares, marca «Entregue». {name} confirma a receção, ou o pedido fica
            concluído sozinho ao fim de 2 dias.
          </span>
        </div>
      )}

      {(accepted || order.status === 'ready_for_handover') && (
        <section aria-labelledby={`${id}-cancel`} className="mt-1.5 flex flex-col gap-2">
          <h2 id={`${id}-cancel`} className={kicker}>
            Problemas na entrega
          </h2>
          <Button variant="danger" className="w-full" onClick={onCancel}>
            Cancelar pedido
          </Button>
          <p className={smallClass}>
            Só se {name} não aparecer ou desistir no momento da entrega. Tens de indicar o motivo. O
            stock volta para a loja.
          </p>
        </section>
      )}
    </>
  );
}
