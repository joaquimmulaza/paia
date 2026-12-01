// Ecrã A02 · Lojas (administração, modo denso): as aprovadas e as suspensas, com o dono, os
// produtos, os pedidos dos últimos 30 dias, as denúncias abertas e o estado. Suspender e
// reativar abrem o diálogo da A02b. As candidaturas ficam no A01.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { controlClass } from '@/features/seller/components/form-ui';
import { RpcError } from '@/lib/rpc';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useDocumentTitle } from '@/lib/use-document-title';
import { cn } from '@/lib/utils';
import { AdminShell } from './AdminShell';
import { boxClass, tdClass, thClass } from './admin-ui';
import { setStoreSuspension } from './moderation-api';
import { invalidateModeration, useAdminStores } from './moderation-queries';
import type { AdminStore, SuspensionReason } from './moderation-types';
import { SuspendDialog } from './SuspendDialog';

const tagBase =
  'rounded-sm border-2 border-ink px-2 py-0.5 font-display text-tag font-bold uppercase';

export function StoresAdminPage() {
  useDocumentTitle('Lojas · Administração');
  const id = useId();
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<AdminStore['status'] | ''>('');
  const query = useDebouncedValue(q.trim(), 300);
  const list = useAdminStores(query, status || undefined);
  const [target, setTarget] = useState<AdminStore | null>(null);
  const items = list.data ?? [];

  async function confirm(input: { reason?: SuspensionReason; note: string }) {
    if (!target) return;
    const suspended = target.status === 'approved';
    try {
      await setStoreSuspension({
        storeId: target.id,
        suspended,
        ...(suspended ? { reason: input.reason } : {}),
        note: input.note,
        expectedStatus: target.status,
      });
    } catch (e) {
      if (e instanceof RpcError && e.code === 'ALREADY_DECIDED') {
        await invalidateModeration(queryClient);
      }
      throw e;
    }
    toast.success(`${target.name} foi ${suspended ? 'suspensa' : 'reativada'}.`);
    setTarget(null);
    await invalidateModeration(queryClient);
  }

  return (
    <AdminShell active="lojas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 font-display text-title font-bold">Lojas</h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor={`${id}-q`}>
            Pesquisar lojas
          </label>
          <input
            id={`${id}-q`}
            type="search"
            className={cn(controlClass, 'min-h-11 w-auto border py-2')}
            placeholder="Pesquisar loja ou proprietário"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <label className="sr-only" htmlFor={`${id}-status`}>
            Estado
          </label>
          <select
            id={`${id}-status`}
            className={cn(controlClass, 'min-h-11 w-auto border py-2')}
            value={status}
            onChange={(e) => setStatus(e.target.value as AdminStore['status'] | '')}
          >
            <option value="">Todos os estados</option>
            <option value="approved">Aprovadas</option>
            <option value="suspended">Suspensas</option>
          </select>
        </div>
      </div>
      <section aria-label="Lista de lojas" className={boxClass}>
        {list.isPending && (
          <p role="status" className="m-0 p-4">
            <span className="sr-only">A carregar as lojas…</span>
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
          <p className="m-0 p-4 font-display font-bold">Não há lojas com estes filtros.</p>
        )}
        {items.length > 0 && (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse font-body text-sm leading-5">
              <thead>
                <tr>
                  {[
                    'Loja',
                    'Proprietário',
                    'Produtos',
                    'Pedidos (30 dias)',
                    'Denúncias',
                    'Estado',
                  ].map((h) => (
                    <th key={h} scope="col" className={thClass}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className={thClass}>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => {
                  const suspended = s.status === 'suspended';
                  return (
                    <tr key={s.id} className="[&:last-child>td]:border-b-0">
                      <td className={cn(tdClass, 'font-bold')}>{s.name}</td>
                      <td className={tdClass}>{s.ownerName}</td>
                      <td className={tdClass}>{s.productsCount}</td>
                      <td className={tdClass}>{s.orders30d}</td>
                      <td className={tdClass}>{s.openReports > 0 ? s.openReports : '—'}</td>
                      <td className={tdClass}>
                        <span
                          className={cn(tagBase, suspended ? 'bg-warning-tint' : 'bg-success-tint')}
                        >
                          {suspended ? 'Suspensa' : 'Aprovada'}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`${suspended ? 'Reativar' : 'Suspender'} ${s.name}`}
                          onClick={() => setTarget(s)}
                        >
                          {suspended ? 'Reativar' : 'Suspender'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <SuspendDialog
        store={target}
        onOpenChange={(open) => !open && setTarget(null)}
        onConfirm={confirm}
      />
    </AdminShell>
  );
}
