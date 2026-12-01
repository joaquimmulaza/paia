// Ecrã A04 · Denúncias (administração, modo denso), com os estados da A04b. «Abertas · N» (da
// mais antiga) e «Resolvidas» (da mais recente); a lista à esquerda e o detalhe à direita.
// Depois de resolver, passa à seguinte (ou ao vazio). Nunca mostra quem denunciou.
import { CircleCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { formatDayTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { AdminShell } from './AdminShell';
import { boxClass, chipClass, rowButtonClass, smallClass, tdClass, thClass } from './admin-ui';
import { KIND_LABEL, reasonLabel, resolutionLabel } from './moderation-labels';
import { useOpenReportsCount, useReports } from './moderation-queries';
import type { ReportStatus, ReportSummary } from './moderation-types';
import { ReportDetail } from './ReportDetail';

function subtitle(r: ReportSummary): string {
  if (r.targetKind === 'user') return `Comprador · pedido #${r.orderCode ?? ''}`;
  if (r.targetKind === 'order_store') return `Loja · pedido #${r.orderCode ?? ''}`;
  if (r.targetKind === 'store') return 'Loja';
  return `${KIND_LABEL[r.targetKind]} · ${r.storeName ?? ''}`;
}

export function ReportsPage() {
  useDocumentTitle('Denúncias · Administração');
  const now = useNow(60_000);
  const [status, setStatus] = useState<ReportStatus>('open');
  const list = useReports(status);
  const count = useOpenReportsCount();
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const firstId = items[0]?.id ?? null;
  useEffect(() => {
    if (selectedId === null && firstId !== null) setSelectedId(firstId);
  }, [selectedId, firstId]);
  const activeId = selectedId ?? firstId;

  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const emptyRef = useRef<HTMLParagraphElement>(null);
  const clearFocusTarget = useCallback(() => setFocusTarget(null), []);
  const showEmpty = list.isSuccess && items.length === 0;
  useEffect(() => {
    if (focusTarget === 'empty' && showEmpty) {
      emptyRef.current?.focus();
      setFocusTarget(null);
    }
  }, [focusTarget, showEmpty]);

  function chooseTab(next: ReportStatus) {
    if (next === status) return;
    setStatus(next);
    setSelectedId(null);
  }

  const handleResolved = useCallback(
    async (resolvedId: string) => {
      const before = items.map((r) => r.id);
      const index = before.indexOf(resolvedId);
      const fresh = await list.refetch();
      const after = (fresh.data?.pages.flatMap((p) => p.items) ?? []).filter(
        (r) => r.id !== resolvedId,
      );
      const next =
        after.find((r) => {
          const was = before.indexOf(r.id);
          return was === -1 || was > index;
        }) ??
        after[0] ??
        null;
      setSelectedId(next?.id ?? null);
      setFocusTarget(next?.id ?? 'empty');
    },
    [items, list],
  );

  const openLabel = count.isSuccess ? `Abertas · ${count.data}` : 'Abertas';

  return (
    <AdminShell active="denuncias">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 font-display text-title font-bold">Denúncias</h1>
        <div role="group" aria-label="Filtrar" className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={status === 'open'}
            className={chipClass}
            onClick={() => chooseTab('open')}
          >
            {openLabel}
          </button>
          <button
            type="button"
            aria-pressed={status === 'resolved'}
            className={chipClass}
            onClick={() => chooseTab('resolved')}
          >
            Resolvidas
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4.5">
        <section aria-label="Lista de denúncias" className={cn(boxClass, 'flex-[1_1_380px]')}>
          {list.isPending && (
            <div role="status" className="flex flex-col gap-2 p-4">
              <span className="sr-only">A carregar as denúncias…</span>
              {[0, 1].map((i) => (
                <span key={i} aria-hidden="true" className="h-11 rounded-sm bg-brand-tint" />
              ))}
            </div>
          )}
          {list.isError && (
            <div className="flex flex-col items-start gap-3 p-4">
              <AuthErrorAlert message={errorMessage(list.error)} />
              <Button
                variant="secondary"
                size="sm"
                loading={list.isFetching}
                onClick={() => void list.refetch()}
              >
                Tentar outra vez
              </Button>
            </div>
          )}
          {showEmpty && (
            <div className="p-4">
              <div className="flex flex-col items-center gap-3 rounded-lg border border-ink bg-surface px-4 py-7 text-center">
                <CircleCheck aria-hidden="true" className="size-8 text-ink" />
                <p
                  ref={emptyRef}
                  tabIndex={-1}
                  className="m-0 font-display text-base leading-[22px] font-bold outline-none"
                >
                  {status === 'open'
                    ? 'Não há denúncias abertas.'
                    : 'Ainda não há denúncias resolvidas.'}
                </p>
                {status === 'open' && (
                  <p className="m-0 max-w-[320px] font-body text-caption font-medium text-ink">
                    Quando alguém denunciar um produto, uma loja, uma avaliação ou uma pessoa,
                    aparece aqui.
                  </p>
                )}
              </div>
            </div>
          )}
          {items.length > 0 && (
            <div className="relative overflow-x-auto">
              <table className="w-full border-collapse font-body text-sm leading-5">
                <thead>
                  <tr>
                    {[
                      'Sobre',
                      status === 'open' ? 'Motivo' : 'Decisão',
                      status === 'open' ? 'Recebida' : 'Resolvida',
                    ].map((h) => (
                      <th key={h} scope="col" className={thClass}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr
                      key={r.id}
                      className={cn(
                        '[&:last-child>td]:border-b-0',
                        r.id === activeId && '[&>td]:bg-brand-tint',
                      )}
                    >
                      <td className={cn(tdClass, 'min-w-40')}>
                        <button
                          type="button"
                          aria-current={r.id === activeId ? 'true' : undefined}
                          onClick={() => setSelectedId(r.id)}
                          className={rowButtonClass}
                        >
                          {r.targetLabel}
                        </button>
                        <span className={cn(smallClass, 'block')}>{subtitle(r)}</span>
                      </td>
                      <td className={tdClass}>
                        {status === 'open'
                          ? reasonLabel(r.targetKind, r.reason)
                          : r.resolutionCode && resolutionLabel(r.targetKind, r.resolutionCode)}
                      </td>
                      <td className={cn(tdClass, 'whitespace-nowrap')}>
                        {formatDayTime(
                          status === 'open' ? r.createdAt : (r.resolvedAt ?? r.createdAt),
                          now,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {list.hasNextPage && (
                <div className="p-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={list.isFetchingNextPage}
                    onClick={() => void list.fetchNextPage()}
                  >
                    Carregar mais
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        {activeId !== null && !showEmpty && (
          <ReportDetail
            key={activeId}
            reportId={activeId}
            onResolved={(id) => void handleResolved(id)}
            focusTitle={focusTarget === activeId}
            onTitleFocused={clearFocusTarget}
          />
        )}
      </div>
    </AdminShell>
  );
}
