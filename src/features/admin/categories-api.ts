// Categorias (A05r). As funções da base verificam `is_admin`, normalizam o nome e recusam um
// nome repetido (NAME_TAKEN); aqui só se chama e se converte.
import { exec, rows } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import type { AdminCategory } from './categories-types';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  position: number;
  is_visible: boolean;
  products_count: number;
  stores_count: number;
}

export async function listAdminCategories(): Promise<AdminCategory[]> {
  const data = await exec(() => supabase.rpc('admin_list_categories'));
  return rows<CategoryRow>(data).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    position: r.position,
    isVisible: r.is_visible,
    productsCount: r.products_count,
    storesCount: r.stores_count,
  }));
}

/** Cria (id nulo, no fim da ordem) ou muda o nome. Devolve o id. */
export async function saveCategory(input: { id: string | null; name: string }): Promise<string> {
  const data = await exec(() =>
    supabase.rpc('admin_save_category', {
      p_id: input.id as string,
      p_name: input.name,
    }),
  );
  return data as string;
}

export async function setCategoryVisible(id: string, visible: boolean): Promise<void> {
  await exec(() => supabase.rpc('admin_set_category_visible', { p_id: id, p_visible: visible }));
}

/** A ordem completa: todas as categorias, uma vez cada. */
export async function reorderCategories(ids: string[]): Promise<void> {
  await exec(() => supabase.rpc('admin_reorder_categories', { p_ids: ids }));
}
