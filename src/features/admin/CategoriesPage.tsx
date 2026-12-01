// Ecrã A05r · Categorias (administração, modo denso): adicionar, mudar o nome, ordenar e
// mostrar/esconder. Uma categoria nunca se apaga; escondida, sai do Início e dos filtros, mas
// os produtos e as lojas que a usam continuam visíveis. A ordem é a dos atalhos no Início.
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AuthErrorAlert, errorMessage } from '@/features/auth/AuthErrorAlert';
import { controlClass, FieldError } from '@/features/seller/components/form-ui';
import { MESSAGES } from '@/lib/errors';
import { useDocumentTitle } from '@/lib/use-document-title';
import { cn, focusRing } from '@/lib/utils';
import { AdminShell } from './AdminShell';
import { boxClass, smallClass, tdClass, thClass } from './admin-ui';
import { reorderCategories, saveCategory, setCategoryVisible } from './categories-api';
import { invalidateCategories, useAdminCategories } from './categories-queries';
import type { AdminCategory } from './categories-types';
import { RenameCategoryDialog } from './RenameCategoryDialog';

const tagClass =
  'ml-2 rounded-sm border-2 border-ink bg-paper px-2 py-0.5 font-display text-tag font-bold uppercase';
const iconButtonClass = cn(
  'inline-flex size-11 cursor-pointer items-center justify-center rounded-md border border-ink bg-surface text-ink',
  'hover:bg-brand-tint disabled:cursor-progress',
  focusRing,
);

export function CategoriesPage() {
  useDocumentTitle('Categorias · Administração');
  const id = useId();
  const queryClient = useQueryClient();
  const list = useAdminCategories();
  const items = useMemo(() => list.data ?? [], [list.data]);
  const [name, setName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<AdminCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [refocus, setRefocus] = useState<{ id: string; dir: 'up' | 'down'; index: number } | null>(
    null,
  );
  const nameRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  // Depois de mover, o foco fica na mesma categoria (o botão da mesma direção, ou o outro se
  // a categoria chegou à ponta).
  useEffect(() => {
    if (!refocus || !tableRef.current) return;
    const row = tableRef.current.querySelector<HTMLElement>(`[data-category="${refocus.id}"]`);
    // Espera pela lista nova: antes dela, a categoria ainda está no sítio antigo.
    if (!row || items.findIndex((c) => c.id === refocus.id) !== refocus.index) return;
    const wanted = row.querySelector<HTMLElement>(`[data-move="${refocus.dir}"]`);
    (wanted ?? row.querySelector<HTMLElement>('[data-move]'))?.focus();
    setRefocus(null);
  }, [items, refocus]);

  async function add() {
    if (adding) return;
    if (!name.trim()) {
      setAddError(MESSAGES.categoryNameRequired);
      nameRef.current?.focus();
      return;
    }
    setAdding(true);
    try {
      await saveCategory({ id: null, name });
      toast.success('Categoria adicionada.');
      setName('');
      setAddError(null);
      await invalidateCategories(queryClient);
    } catch (e) {
      setAddError(e instanceof Error && e.message ? e.message : MESSAGES.generic);
      nameRef.current?.focus();
    } finally {
      setAdding(false);
    }
  }

  async function rename(next: string) {
    if (!renaming) return;
    await saveCategory({ id: renaming.id, name: next });
    toast.success('Guardámos o nome.');
    setRenaming(null);
    await invalidateCategories(queryClient);
  }

  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : MESSAGES.generic);
    } finally {
      setBusy(false);
      await invalidateCategories(queryClient);
    }
  }

  function move(category: AdminCategory, dir: 'up' | 'down') {
    const ids = items.map((c) => c.id);
    const i = ids.indexOf(category.id);
    const j = dir === 'up' ? i - 1 : i + 1;
    const a = ids[i];
    const b = ids[j];
    if (a === undefined || b === undefined) return;
    ids[i] = b;
    ids[j] = a;
    setRefocus({ id: category.id, dir, index: j });
    void run(() => reorderCategories(ids), 'Guardámos a ordem.');
  }

  return (
    <AdminShell active="categorias">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="m-0 font-display text-title font-bold">Categorias</h1>
        <div className="flex flex-wrap items-start gap-2.5">
          <div className="flex flex-col gap-1.5">
            <label className="sr-only" htmlFor={`${id}-new`}>
              Nova categoria
            </label>
            <input
              ref={nameRef}
              id={`${id}-new`}
              className={cn(controlClass, 'min-h-11 w-auto border py-2')}
              placeholder="Nome da nova categoria"
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setAddError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void add();
              }}
              aria-invalid={addError ? true : undefined}
              aria-describedby={addError ? `${id}-new-error` : undefined}
            />
            {addError && <FieldError id={`${id}-new-error`}>{addError}</FieldError>}
          </div>
          <Button size="sm" loading={adding} onClick={() => void add()}>
            Adicionar
          </Button>
        </div>
      </div>
      <p className={cn(smallClass, 'm-0 text-[13px]')}>
        A ordem aqui é a ordem dos atalhos no Início. Uma categoria escondida deixa de aparecer no
        Início e nos filtros; os produtos e as lojas que a usam continuam visíveis.
      </p>
      <section aria-label="Lista de categorias" className={cn(boxClass, 'max-w-[900px]')}>
        {list.isPending && (
          <p role="status" className="m-0 p-4">
            <span className="sr-only">A carregar as categorias…</span>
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
        {items.length > 0 && (
          <div className="relative overflow-x-auto">
            <table ref={tableRef} className="w-full border-collapse font-body text-sm leading-5">
              <thead>
                <tr>
                  {['Ordem', 'Categoria', 'Produtos', 'Lojas', 'Visível'].map((h) => (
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
                {items.map((c, i) => (
                  <tr key={c.id} data-category={c.id}>
                    <td className={tdClass}>{i + 1}</td>
                    <td className={tdClass}>
                      <strong>{c.name}</strong>
                      {!c.isVisible && <span className={tagClass}>Escondida</span>}
                    </td>
                    <td className={tdClass}>{c.productsCount}</td>
                    <td className={tdClass}>{c.storesCount}</td>
                    <td className={tdClass}>
                      <Switch
                        checked={c.isVisible}
                        disabled={busy}
                        aria-label={`${c.name} visível`}
                        onCheckedChange={(visible) =>
                          void run(
                            () => setCategoryVisible(c.id, visible),
                            `${c.name} está ${visible ? 'visível' : 'escondida'}.`,
                          )
                        }
                      />
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="link" size="sm" onClick={() => setRenaming(c)}>
                          Mudar nome
                        </Button>
                        {i > 0 && (
                          <button
                            type="button"
                            data-move="up"
                            className={iconButtonClass}
                            aria-label={`Subir ${c.name}`}
                            aria-disabled={busy || undefined}
                            onClick={() => move(c, 'up')}
                          >
                            <ChevronUp aria-hidden="true" className="size-5" />
                          </button>
                        )}
                        {i < items.length - 1 && (
                          <button
                            type="button"
                            data-move="down"
                            className={iconButtonClass}
                            aria-label={`Descer ${c.name}`}
                            aria-disabled={busy || undefined}
                            onClick={() => move(c, 'down')}
                          >
                            <ChevronDown aria-hidden="true" className="size-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <RenameCategoryDialog
        category={renaming}
        onOpenChange={(open) => !open && setRenaming(null)}
        onConfirm={rename}
      />
    </AdminShell>
  );
}
