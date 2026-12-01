// A06 · O detalhe de um pedido para o suporte: estado, pessoas (ligadas ao A06c), itens,
// entrega e histórico. Sem telefones. «Cancelar pedido» só quando a equipa pode cancelar.
import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { OrderHistory } from '@/features/orders/components/OrderHistory';
import { locationSummary, STATUS_TAG } from '@/features/orders/labels';
import { formatKz } from '@/lib/format';
import { cn, focusRing } from '@/lib/utils';
import { boxClass, smallClass } from './admin-ui';
import { supportHistoryLine } from './support-text';
import type { SupportOrder } from './support-types';

const dlClass =
  'm-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 font-body text-sm leading-5';
const personLink = cn('font-bold text-ink underline underline-offset-3', focusRing);

export function SupportOrderDetail({
  order,
  now,
  onCancel,
}: {
  order: SupportOrder;
  now: Date;
  onCancel: () => void;
}) {
  const id = useId();
  const tag = STATUS_TAG[order.status];
  const items = order.items.map((i) => `${i.quantity} × ${i.productName}`).join(', ');
  return (
    <section
      aria-labelledby={id}
      className={cn(boxClass, 'flex min-w-0 flex-[1_1_380px] flex-col')}
    >
      <div className="flex items-center justify-between gap-2.5 border-b border-ink px-4 py-3">
        <h2 id={id} className="m-0 font-display text-[18px] leading-[22px] font-bold">
          Pedido #{order.code}
        </h2>
        <span className={tagClass[tag.variant]}>{tag.label}</span>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <dl className={dlClass}>
          <dt className="font-medium text-ink-muted">Comprador</dt>
          <dd className="m-0">
            <Link to={`?ver=utilizadores&pessoa=${order.buyerId}`} className={personLink}>
              {order.buyerDisplayName}
            </Link>
          </dd>
          <dt className="font-medium text-ink-muted">Loja</dt>
          <dd className="m-0">
            {order.store.name} ·{' '}
            <Link to={`?ver=utilizadores&pessoa=${order.ownerId}`} className={personLink}>
              dono da loja
            </Link>
          </dd>
          <dt className="font-medium text-ink-muted">Total</dt>
          <dd className="m-0">
            {items} · {formatKz(order.totalKz)}
          </dd>
          <dt className="font-medium text-ink-muted">Entrega</dt>
          <dd className="m-0">{locationSummary(order.delivery)}</dd>
        </dl>
        <OrderHistory events={order.events} now={now} line={supportHistoryLine} />
        {order.canCancel && (
          <div>
            <Button variant="danger" size="sm" onClick={onCancel}>
              Cancelar pedido
            </Button>
          </div>
        )}
        <p className={cn(smallClass, 'm-0')}>
          Só podes cancelar um pedido «Por aceitar», «Aceite» ou «Pronto para entrega». Para um
          pedido entregue, usa as denúncias.
        </p>
        <p className={cn(smallClass, 'm-0')}>
          Aqui vês estados, datas e quem fez o quê. Os contactos ficam na pessoa, em «Utilizadores»,
          e pedem um motivo.
        </p>
        <p className={cn(smallClass, 'm-0')}>
          Nenhum formulário desta área dá permissões de administração. Novos administradores são
          criados por um procedimento técnico à parte.
        </p>
      </div>
    </section>
  );
}
