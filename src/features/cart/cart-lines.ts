// Contas do carrinho (C07, C08): agrupar por loja, subtotais e o que há para corrigir.
// O servidor volta a verificar tudo no checkout; aqui é só o que o ecrã mostra.
import { formatKz } from '@/lib/format';
import type { CartLine } from './types';

/**
 * O que impede o envio de uma linha: já não está à venda, esgotou (stock 0), ou a quantidade
 * passou do stock. `null` quando está tudo bem.
 */
export type LineProblem = 'unavailable' | 'soldout' | 'over' | null;

export function lineProblem(line: CartLine): LineProblem {
  if (!line.available || line.unitPriceKz === null) return 'unavailable';
  const stock = line.stock ?? 0;
  if (stock <= 0) return 'soldout';
  if (line.quantity > stock) return 'over';
  return null;
}

/** O preço da linha; as indisponíveis não contam. */
export function lineTotal(line: CartLine): number {
  return line.available && line.unitPriceKz !== null ? line.unitPriceKz * line.quantity : 0;
}

export interface StoreGroup {
  storeId: string;
  storeName: string;
  storeSlug: string;
  lines: CartLine[];
  /** A soma das linhas à venda: é o `expected_total_kz` desta loja no checkout. */
  subtotalKz: number;
}

/** Uma entrada por loja, pela ordem em que a loja aparece no carrinho. */
export function groupByStore(lines: CartLine[]): StoreGroup[] {
  const groups = new Map<string, StoreGroup>();
  for (const line of lines) {
    let group = groups.get(line.storeId);
    if (!group) {
      group = {
        storeId: line.storeId,
        storeName: line.storeName,
        storeSlug: line.storeSlug,
        lines: [],
        subtotalKz: 0,
      };
      groups.set(line.storeId, group);
    }
    group.lines.push(line);
    group.subtotalKz += lineTotal(line);
  }
  return [...groups.values()];
}

export function cartTotal(groups: StoreGroup[]): number {
  return groups.reduce((sum, g) => sum + g.subtotalKz, 0);
}

/** Identifica o conteúdo do carrinho (produtos e quantidades), seja qual for a ordem. */
export function cartSignature(lines: CartLine[]): string {
  return lines
    .map((l) => `${l.productId}:${l.quantity}`)
    .sort()
    .join(',');
}

/** «1 pedido», «2 pedidos». */
export const ordersLabel = (n: number) => (n === 1 ? '1 pedido' : `${n} pedidos`);
/** «1 produto», «2 produtos». */
export const productsLabel = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

/** Como `formatKz`, mas um total de uma loja só com produtos indisponíveis mostra «0 Kz». */
export const formatTotalKz = (value: number) => (value === 0 ? '0\u00a0Kz' : formatKz(value));
