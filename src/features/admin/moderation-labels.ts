// Rótulos da moderação (folha X05).
import { REPORT_REASONS } from '@/features/reports/reasons';
import type { ReportAudience, ReportReason } from '@/features/reports/types';
import type { ReportResolution, ReportTargetKind, SuspensionReason } from './moderation-types';

export const KIND_LABEL: Record<ReportTargetKind, string> = {
  product: 'Produto',
  store: 'Loja',
  order_store: 'Loja',
  user: 'Comprador',
  review: 'Avaliação',
};

const AUDIENCE: Record<ReportTargetKind, ReportAudience> = {
  product: 'product',
  store: 'store',
  order_store: 'order_buyer',
  user: 'order_seller',
  review: 'review',
};

export function reasonLabel(kind: ReportTargetKind, reason: ReportReason): string {
  return REPORT_REASONS[AUDIENCE[kind]].find((r) => r.code === reason)?.label ?? reason;
}

/** As decisões de cada alvo, com a explicação curta (A04b). */
export const DECISIONS: Record<
  ReportTargetKind,
  { code: ReportResolution; label: string; hint: string }[]
> = {
  product: [
    {
      code: 'hidden',
      label: 'Ocultar o produto',
      hint: 'Sai do catálogo; o vendedor vê o motivo.',
    },
    { code: 'no_action', label: 'Sem ação', hint: 'O produto continua visível.' },
  ],
  review: [
    {
      code: 'hidden',
      label: 'Ocultar a avaliação',
      hint: 'Sai da página da loja e a média é recalculada. Quem a escreveu não é avisado.',
    },
    { code: 'no_action', label: 'Sem ação', hint: 'A avaliação continua visível.' },
  ],
  store: [
    {
      code: 'suspended',
      label: 'Suspender a loja',
      hint: 'Deixa de aparecer e de receber pedidos novos; os pedidos em curso continuam.',
    },
    { code: 'no_action', label: 'Sem ação', hint: 'A loja continua aprovada.' },
  ],
  order_store: [
    {
      code: 'suspended',
      label: 'Suspender a loja',
      hint: 'Deixa de aparecer e de receber pedidos novos; os pedidos em curso continuam.',
    },
    { code: 'no_action', label: 'Sem ação', hint: 'A loja continua aprovada.' },
  ],
  user: [
    {
      code: 'warning',
      label: 'Aviso registado',
      hint: 'Fica no histórico desta pessoa. Ela não é avisada.',
    },
    { code: 'no_action', label: 'Sem ação', hint: 'A denúncia não se confirmou.' },
  ],
};

export function resolutionLabel(kind: ReportTargetKind, code: ReportResolution): string {
  if (code === 'hidden') return kind === 'review' ? 'Avaliação ocultada' : 'Produto ocultado';
  if (code === 'suspended') return 'Loja suspensa';
  if (code === 'warning') return 'Aviso registado';
  return 'Sem ação';
}

export const SUSPENSION_REASONS: { code: SuspensionReason; label: string }[] = [
  { code: 'confirmed_reports', label: 'Denúncias confirmadas' },
  { code: 'forbidden_products', label: 'Produtos não permitidos' },
  { code: 'owner_request', label: 'Pedido do dono' },
  { code: 'other', label: 'Outro' },
];

export function suspensionLabel(code: SuspensionReason): string {
  return SUSPENSION_REASONS.find((r) => r.code === code)?.label ?? code;
}
