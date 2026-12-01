// Ecrã A03 e A03b · Produtos e avaliações (administração, modo denso). Dois separadores no
// endereço (`?ver=avaliacoes`), filtros «Com denúncias» (por omissão; o vazio leva a «Todos», A03c), «Todos» e «Ocultos», e
// pesquisa nos produtos. Ocultar pede o motivo; mostrar confirma. As avaliações aparecem sem
// quem as escreveu.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { controlClass } from '@/features/seller/components/form-ui';
import { formatDayTime, formatKz } from '@/lib/format';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useDocumentTitle } from '@/lib/use-document-title';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { AdminShell } from './AdminShell';
import { boxClass, chipClass, smallClass, tdClass, thClass } from './admin-ui';
import { HideDialog } from './HideDialog';
import { moderateProduct, moderateReview } from './moderation-api';
import { reasonLabel } from './moderation-labels';
import {
  invalidateModeration,
  useModerationProducts,
  useModerationReviews,
} from './moderation-queries';
import type { ModerationFilter, ModerationProduct, ModerationReview } from './moderation-types';

type Target =
  | { kind: 'product'; item: ModerationProduct; mode: 'hide' | 'show' }
  | { kind: 'review'; item: ModerationReview; mode: 'hide' | 'show' };

const tagBase =
  'rounded-sm border-2 border-ink px-2 py-0.5 font-display text-tag font-bold uppercase';

export function ModerationPage() {
  useDocumentTitle('Produtos e avaliações · Administração');
  const [params, setParams] = useSearchParams();
  const tab = params.get('ver') === 'avaliacoes' ? 'reviews' : 'products';
  const [filter, setFilter] = useState<ModerationFilter>('reported');
  const [q, setQ] = useState('');
  const query = useDebouncedValue(q.trim(), 300);
  const [target, setTarget] = useState<Target | null>(null);
  const queryClient = useQueryClient();
  const searchId = useId();
  const filterRef = useRef<HTMLSelectElement>(null);

  // A03c: o vazio de «Com denúncias» leva a todos; o foco vai para o filtro, que mudou.
  function showAll() {
    setFilter('all');
    filterRef.current?.focus();
  }

  async function confirm(input: { reason?: string; note: string }) {
    if (!target) return;
    const status = target.mode === 'hide' ? 'hidden' : 'visible';
    const payload = { id: target.item.id, status, ...input } as const;
    if (target.kind === 'product') await moderateProduct(payload);
    else await moderateReview(payload);
    setTarget(null);
    await invalidateModeration(queryClient);
  }

  const what = target?.kind === 'review' ? 'a avaliação' : 'o produto';
  const dialogText =
    target?.mode === 'hide'
      ? target.kind === 'review'
        ? 'Sai da página da loja e a média é recalculada. Quem a escreveu não é avisado. Fecha também as denúncias abertas desta avaliação.'
        : 'Sai do catálogo e o vendedor vê o motivo. Fecha também as denúncias abertas deste produto.'
      : target?.kind === 'review'
        ? 'Volta à página da loja e a média é recalculada.'
        : 'Volta ao catálogo e o vendedor é avisado.';

  return (
    <AdminShell active="produtos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 font-display text-title font-bold">Produtos e avaliações</h1>
        <div role="group" aria-label="Mostrar" className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={tab === 'products'}
            className={chipClass}
            onClick={() => setParams({})}
          >
            Produtos
          </button>
          <button
            type="button"
            aria-pressed={tab === 'reviews'}
            className={chipClass}
            onClick={() => setParams({ ver: 'avaliacoes' })}
          >
            Avaliações
          </button>
          <label className="sr-only" htmlFor={`${searchId}-filter`}>
            Filtro
          </label>
          <select
            ref={filterRef}
            id={`${searchId}-filter`}
            className={cn(controlClass, 'min-h-11 w-auto border py-2')}
            value={filter}
            onChange={(e) => setFilter(e.target.value as ModerationFilter)}
          >
            <option value="reported">Com denúncias</option>
            <option value="all">{tab === 'reviews' ? 'Todas' : 'Todos'}</option>
            <option value="hidden">{tab === 'reviews' ? 'Ocultas' : 'Ocultos'}</option>
          </select>
          {tab === 'products' && (
            <>
              <label className="sr-only" htmlFor={`${searchId}-q`}>
                Pesquisar produtos
              </label>
              <input
                id={`${searchId}-q`}
                type="search"
                className={cn(controlClass, 'min-h-11 w-auto border py-2')}
                placeholder="Pesquisar produto ou loja"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </>
          )}
        </div>
      </div>
      <p className={cn(smallClass, 'm-0 text-[13px]')}>
        {tab === 'products'
          ? 'Os produtos não precisam de aprovação individual: a loja é aprovada uma vez. Aqui ocultas o que não pode estar no catálogo.'
          : 'As avaliações aparecem sem o nome de quem as escreveu. Ocultar pede um motivo para o registo.'}
      </p>
      {tab === 'products' ? (
        <Products filter={filter} q={query} onAct={setTarget} onShowAll={showAll} />
      ) : (
        <Reviews filter={filter} onAct={setTarget} onShowAll={showAll} />
      )}
      <HideDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        mode={target?.mode ?? 'hide'}
        title={`${target?.mode === 'show' ? 'Mostrar' : 'Ocultar'} ${what}?`}
        description={dialogText}
        confirmLabel={`${target?.mode === 'show' ? 'Mostrar' : 'Ocultar'} ${target?.kind === 'review' ? 'avaliação' : 'produto'}`}
        onConfirm={confirm}
      />
    </AdminShell>
  );
}

function StatusTag({ hidden, feminine }: { hidden: boolean; feminine?: boolean }) {
  return (
    <span className={cn(tagBase, hidden ? 'bg-paper' : 'bg-success-tint')}>
      {hidden ? (feminine ? 'Oculta' : 'Oculto') : 'Visível'}
    </span>
  );
}

function ListState({
  pending,
  error,
  retry,
  empty,
  emptyText,
  emptyHint,
  emptyAction,
}: {
  pending: boolean;
  error: unknown;
  retry: () => void;
  empty: boolean;
  emptyText: string;
  emptyHint?: string;
  emptyAction?: { label: string; onClick: () => void };
}) {
  if (pending)
    return (
      <p role="status" className="m-0 p-4">
        <span className="sr-only">A carregar…</span>
      </p>
    );
  if (error)
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        <AuthErrorAlert message={errorMessage(error)} />
        <Button variant="secondary" size="sm" onClick={retry}>
          Tentar outra vez
        </Button>
      </div>
    );
  if (empty)
    return (
      <div className="flex flex-col items-start gap-2.5 p-4">
        <p className="m-0 font-display font-bold">{emptyText}</p>
        {emptyHint && <p className={cn(smallClass, 'm-0')}>{emptyHint}</p>}
        {emptyAction && (
          <Button variant="secondary" size="sm" onClick={emptyAction.onClick}>
            {emptyAction.label}
          </Button>
        )}
      </div>
    );
  return null;
}

function Products({
  filter,
  q,
  onAct,
  onShowAll,
}: {
  filter: ModerationFilter;
  q: string;
  onAct: (t: Target) => void;
  onShowAll: () => void;
}) {
  const list = useModerationProducts(filter, q);
  const items = list.data ?? [];
  return (
    <section aria-label="Lista de produtos" className={boxClass}>
      <ListState
        pending={list.isPending}
        error={list.isError ? list.error : null}
        retry={() => void list.refetch()}
        empty={list.isSuccess && items.length === 0}
        emptyText={filter === 'reported' ? 'Não há produtos com denúncias.' : 'Não há produtos.'}
        {...(filter === 'reported' && {
          emptyHint:
            'Também podes ver todos os produtos e ocultar o que não pode estar no catálogo.',
          emptyAction: { label: 'Ver todos os produtos', onClick: onShowAll },
        })}
      />
      {items.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse font-body text-sm leading-5">
            <thead>
              <tr>
                {['Produto', 'Loja', 'Preço', 'Denúncias', 'Estado'].map((h) => (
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
              {items.map((p) => {
                const hidden = p.moderationStatus === 'hidden';
                return (
                  <tr key={p.id} className="[&:last-child>td]:border-b-0">
                    <td className={cn(tdClass, 'font-bold')}>
                      {p.name}
                      {hidden && p.moderationReason && (
                        <span className={cn(smallClass, 'block font-medium')}>
                          {p.moderationReason}
                        </span>
                      )}
                    </td>
                    <td className={tdClass}>{p.storeName}</td>
                    <td className={cn(tdClass, 'whitespace-nowrap')}>{formatKz(p.priceKz)}</td>
                    <td className={tdClass}>
                      {p.openReports > 0 && p.topReason
                        ? `${p.openReports} · ${reasonLabel('product', p.topReason)}`
                        : '—'}
                    </td>
                    <td className={tdClass}>
                      <StatusTag hidden={hidden} />
                    </td>
                    <td className={tdClass}>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`${hidden ? 'Mostrar' : 'Ocultar'} ${p.name}`}
                        onClick={() =>
                          onAct({ kind: 'product', item: p, mode: hidden ? 'show' : 'hide' })
                        }
                      >
                        {hidden ? 'Mostrar' : 'Ocultar'}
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
  );
}

function Reviews({
  filter,
  onAct,
  onShowAll,
}: {
  filter: ModerationFilter;
  onAct: (t: Target) => void;
  onShowAll: () => void;
}) {
  const list = useModerationReviews(filter);
  const now = useNow(60_000);
  const items = list.data ?? [];
  return (
    <section aria-label="Lista de avaliações" className={boxClass}>
      <ListState
        pending={list.isPending}
        error={list.isError ? list.error : null}
        retry={() => void list.refetch()}
        empty={list.isSuccess && items.length === 0}
        emptyText={
          filter === 'reported' ? 'Não há avaliações com denúncias.' : 'Não há avaliações.'
        }
        {...(filter === 'reported' && {
          emptyHint: 'Também podes ver todas as avaliações e ocultar as que não cumprem as regras.',
          emptyAction: { label: 'Ver todas as avaliações', onClick: onShowAll },
        })}
      />
      {items.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse font-body text-sm leading-5">
            <thead>
              <tr>
                {['Avaliação', 'Loja', 'Denúncias', 'Estado'].map((h) => (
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
              {items.map((v) => {
                const hidden = v.moderationStatus === 'hidden';
                const label = `${v.rating} de 5`;
                return (
                  <tr key={v.id} className="[&:last-child>td]:border-b-0">
                    <td className={cn(tdClass, 'min-w-60')}>
                      <strong>{label}</strong>
                      {v.comment && <span> · «{v.comment}»</span>}
                      <span className={cn(smallClass, 'block')}>
                        {formatDayTime(v.createdAt, now)}
                      </span>
                    </td>
                    <td className={tdClass}>{v.storeName}</td>
                    <td className={tdClass}>{v.openReports > 0 ? v.openReports : '—'}</td>
                    <td className={tdClass}>
                      <StatusTag hidden={hidden} feminine />
                    </td>
                    <td className={tdClass}>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`${hidden ? 'Mostrar' : 'Ocultar'} a avaliação de ${label}`}
                        onClick={() =>
                          onAct({ kind: 'review', item: v, mode: hidden ? 'show' : 'hide' })
                        }
                      >
                        {hidden ? 'Mostrar' : 'Ocultar'}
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
  );
}
