// Os motivos de cada folha «Denunciar» (spec do F4a §3; textos da folha X04). A ordem é a da
// folha; «Outro» é sempre o último e pede uma descrição. Os códigos são os do servidor.
import type { ReportAudience, ReportReason } from './types';

export interface ReasonOption {
  code: ReportReason;
  label: string;
}

const OTHER: ReasonOption = { code: 'other', label: 'Outro' };

export const REPORT_REASONS: Record<ReportAudience, ReasonOption[]> = {
  product: [
    { code: 'expired', label: 'Fora da validade ou estragado' },
    { code: 'forbidden_product', label: 'Produto não permitido' },
    { code: 'misleading', label: 'Fotos ou descrição enganosas' },
    { code: 'personal_contacts', label: 'Contactos pessoais nas fotos ou no texto' },
    OTHER,
  ],
  store: [
    { code: 'forbidden_products', label: 'Produtos não permitidos' },
    { code: 'offensive', label: 'Comportamento ofensivo' },
    { code: 'scam', label: 'Possível burla' },
    OTHER,
  ],
  order_buyer: [
    { code: 'not_received', label: 'Não recebi o pedido' },
    { code: 'different_item', label: 'Recebi diferente do pedido' },
    { code: 'quality', label: 'Problema com a qualidade' },
    { code: 'seller_behaviour', label: 'Comportamento do vendedor' },
    OTHER,
  ],
  order_seller: [
    { code: 'no_show', label: 'Não apareceu na entrega' },
    { code: 'offensive', label: 'Comportamento ofensivo' },
    OTHER,
  ],
  review: [
    { code: 'offensive', label: 'Ofensiva' },
    { code: 'personal_data', label: 'Tem dados pessoais' },
    { code: 'off_topic', label: 'Não é sobre esta compra' },
    OTHER,
  ],
};
