import { describe, expect, it } from 'vitest';
import { sellerClosedReason, sellerStatusText } from '@/features/seller/orders/seller-order-text';
import { detail } from '../../orders/fixtures';

describe('cancelado pela equipa, visto pelo vendedor (V09e)', () => {
  const order = detail({
    status: 'cancelled',
    cancelledBy: 'admin',
    cancelReasonText: 'O vendedor não respondeu ao pedido em 3 dias.',
  });
  it('o estado e o motivo', () => {
    expect(sellerStatusText(order)).toBe(
      'A equipa do PAIÁ cancelou este pedido. O stock voltou para a loja.',
    );
    expect(sellerClosedReason(order)).toBe('O vendedor não respondeu ao pedido em 3 dias.');
  });
});
