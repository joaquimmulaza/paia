// Ecrã A06 · Utilizadores e pedidos (suporte, modo denso). Dois separadores no endereço:
// «Pedidos» (por omissão) e «Utilizadores» (`?ver=utilizadores`, com `&pessoa=<id>` para abrir
// uma pessoa a partir de um pedido). Nenhuma lista mostra contactos.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { tagClass } from '@/features/catalog/components/tag-styles';
import { STATUS_TAG } from '@/features/orders/labels';
import { controlClass } from '@/features/seller/components/form-ui';
import { formatDayTime, formatKz } from '@/lib/format';
import { RpcError } from '@/lib/rpc';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { AdminShell } from './AdminShell';
import { boxClass, chipClass, rowButtonClass, smallClass, tdClass, thClass } from './admin-ui';
import { CancelOrderDialog } from './CancelOrderDialog';
import { cancelOrder } from './support-api';
import { invalidateSupport, useSupportOrder, useSupportOrders } from './support-queries';
import { SupportOrderDetail } from './SupportOrderDetail';
import { SupportUsers } from './SupportUsers';

export function SupportPage() {
  useDocumentTitle('Utilizadores e pedidos · Administração');
  const [params, setParams] = useSearchParams();
  const tab = params.get('ver') === 'utilizadores' ? 'users' : 'orders';
  return (
    <AdminShell active="suporte">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 font-display text-title font-bold">Utilizadores e pedidos</h1>
        <div role="group" aria-label="Mostrar" className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={tab === 'orders'}
            className={chipClass}
            onClick={() => setParams({})}
          >
            Pedidos
          </button>
          <button
            type="button"
            aria-pressed={tab === 'users'}
            className={chipClass}
            onClick={() => setParams({ ver: 'utilizadores' })}
          >
            Utilizadores
          </button>
        </div>
      </div>
      {tab === 'orders' ? <SupportOrders /> : <SupportUsers personId={params.get('pessoa')} />}
    </AdminShell>
  );
}

function SupportOrders() {
  const id = useId();
  const now = useNow(60_000);
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const query = useDebouncedValue(q.trim(), 300);
  const list = useSupportOrders(query);
  const [code, setCode] = useState<string | null>(null);
  const order = useSupportOrder(code);
  const [cancelling, setCancelling] = useState(false);
  const items = list.data ?? [];

  async function confirmCancel(reason: string) {
    if (!order.data) return;
    try {
      await cancelOrder({ orderId: order.data.id, reason, expectedStatus: order.data.status });
    } catch (e) {
      if (
        e instanceof RpcError &&
        (e.code === 'ALREADY_DECIDED' || e.code === 'INVALID_TRANSITION')
      ) {
        await invalidateSupport(queryClient);
      }
      throw e;
    }
    toast.success(`Cancelámos o pedido #${order.data.code}.`);
    setCancelling(false);
    await invalidateSupport(queryClient);
  }

  return (
    <>
      <div>
        <label className="sr-only" htmlFor={`${id}-q`}>
          Código do pedido
        </label>
        <input
          id={`${id}-q`}
          type="search"
          className={cn(controlClass, 'min-h-11 w-full max-w-80 border py-2')}
          placeholder="Código do pedido"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-start gap-4.5">
        <section aria-label="Pedidos" className={cn(boxClass, 'flex-[2_1_560px]')}>
          {query === '' && (
            <p className={cn(smallClass, 'm-0 p-4 text-[13px]')}>
              Escreve o código do pedido para veres o estado e o histórico.
            </p>
          )}
          {list.isError && (
            <div className="flex flex-col items-start gap-3 p-4">
              <AuthErrorAlert message={errorMessage(list.error)} />
              <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
                Tentar outra vez
              </Button>
            </div>
          )}
          {list.isSuccess && items.length === 0 && (
            <div className="flex flex-col gap-2 p-4">
              <p className="m-0 font-display font-bold">
                Não encontrámos nenhum pedido com esse código.
              </p>
              <p className={cn(smallClass, 'm-0 text-[13px]')}>
                O código tem 6 letras e números, como no pedido do comprador. O # é opcional.
              </p>
            </div>
          )}
          {items.length > 0 && (
            <div className="relative overflow-x-auto">
              <table className="w-full border-collapse font-body text-sm leading-5">
                <thead>
                  <tr>
                    {['Pedido', 'Comprador', 'Loja', 'Total', 'Estado', 'Enviado'].map((h) => (
                      <th key={h} scope="col" className={thClass}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((o) => {
                    const tag = STATUS_TAG[o.status];
                    return (
                      <tr
                        key={o.id}
                        aria-selected={o.code === code}
                        className="aria-selected:bg-brand-tint"
                      >
                        <td className={tdClass}>
                          <button
                            type="button"
                            className={rowButtonClass}
                            onClick={() => setCode(o.code)}
                          >
                            #{o.code}
                          </button>
                        </td>
                        <td className={tdClass}>{o.buyerName}</td>
                        <td className={tdClass}>{o.storeName}</td>
                        <td className={tdClass}>{formatKz(o.totalKz)}</td>
                        <td className={tdClass}>
                          <span className={tagClass[tag.variant]}>{tag.label}</span>
                        </td>
                        <td className={tdClass}>{formatDayTime(o.createdAt, now)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {code !== null && order.isError && (
          <section className={cn(boxClass, 'flex-[1_1_380px] p-4')}>
            <AuthErrorAlert message={errorMessage(order.error)} />
          </section>
        )}
        {order.data && (
          <SupportOrderDetail order={order.data} now={now} onCancel={() => setCancelling(true)} />
        )}
      </div>
      <CancelOrderDialog
        code={cancelling && order.data ? order.data.code : null}
        onOpenChange={(open) => !open && setCancelling(false)}
        onConfirm={confirmCancel}
      />
    </>
  );
}
