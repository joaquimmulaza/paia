import { describe, expect, it } from 'vitest';
import { REPORT_REASONS } from '@/features/reports/reasons';

describe('REPORT_REASONS', () => {
  it.each([
    ['product', ['expired', 'forbidden_product', 'misleading', 'personal_contacts', 'other']],
    ['store', ['forbidden_products', 'offensive', 'scam', 'other']],
    ['order_buyer', ['not_received', 'different_item', 'quality', 'seller_behaviour', 'other']],
    ['order_seller', ['no_show', 'offensive', 'other']],
    ['review', ['offensive', 'personal_data', 'off_topic', 'other']],
  ] as const)('%s tem os motivos do servidor, com «Outro» no fim', (audience, codes) => {
    expect(REPORT_REASONS[audience].map((r) => r.code)).toEqual(codes);
    expect(REPORT_REASONS[audience].at(-1)?.label).toBe('Outro');
    for (const r of REPORT_REASONS[audience]) expect(r.label.length).toBeGreaterThan(0);
  });
});
