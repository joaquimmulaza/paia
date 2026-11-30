import { describe, expect, it } from 'vitest';
import { locationSummary, MODE_LABEL, STATUS_TAG } from '@/features/orders/labels';

describe('STATUS_TAG', () => {
  it.each([
    ['pending_seller', 'A aguardar', 'waiting'],
    ['accepted', 'Aceite', 'accepted'],
    ['ready_for_handover', 'Pronto', 'ready'],
    ['delivered', 'Entregue', 'delivered'],
    ['completed', 'Concluído', 'done'],
    ['rejected', 'Rejeitado', 'cancelled'],
    ['cancelled', 'Cancelado', 'cancelled'],
  ] as const)('%s → %s (%s)', (status, label, variant) => {
    expect(STATUS_TAG[status]).toEqual({ label, variant });
  });
});

describe('modalidade e local', () => {
  it('rótulos', () => {
    expect(MODE_LABEL).toEqual({
      classroom: 'Entrega na sala',
      meeting_point: 'Ponto de encontro',
      arrange: 'Combinar com o vendedor',
    });
  });

  it('resumo do local', () => {
    expect(
      locationSummary({ mode: 'classroom', building: 'Bloco B', room: '12', meetingPoint: null }),
    ).toBe('Entrega na sala · Bloco B · 12');
    expect(
      locationSummary({
        mode: 'meeting_point',
        building: null,
        room: null,
        meetingPoint: 'Cantina',
      }),
    ).toBe('Ponto de encontro · Cantina');
    expect(
      locationSummary({ mode: 'arrange', building: null, room: null, meetingPoint: null }),
    ).toBe('Combinar com o vendedor');
  });
});
