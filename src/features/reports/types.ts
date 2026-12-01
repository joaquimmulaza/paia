import type { Database } from '@/types/database';

export type ReportReason = Database['public']['Enums']['report_reason'];

/** O que se denuncia: diretamente (produto, loja, avaliação) ou a partir de um pedido. */
export type ReportKind = 'product' | 'store' | 'review' | 'order';

/** Quem vê a folha e que motivos lhe aparecem (o pedido tem dois lados). */
export type ReportAudience = 'product' | 'store' | 'review' | 'order_buyer' | 'order_seller';

export interface ReportInput {
  kind: ReportKind;
  id: string;
  reason: ReportReason;
  description: string | null;
}
