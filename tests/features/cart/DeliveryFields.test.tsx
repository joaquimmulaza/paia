import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DeliveryFields } from '@/features/cart/components/DeliveryFields';
import { emptyDraft, type DeliveryDraft, type DeliveryErrors } from '@/features/cart/delivery';
import { MESSAGES } from '@/lib/errors';

// 10:05 em Luanda.
const NOW = new Date('2026-11-30T09:05:00Z');

function Harness({
  errors = {},
  onDraft,
  variant = 'notes',
}: {
  errors?: DeliveryErrors;
  onDraft?: (d: DeliveryDraft) => void;
  variant?: 'notes' | 'message';
}) {
  const [draft, setDraft] = useState(emptyDraft());
  const change = (d: DeliveryDraft) => {
    setDraft(d);
    onDraft?.(d);
  };
  return variant === 'notes' ? (
    <DeliveryFields value={draft} onChange={change} errors={errors} now={NOW} withNotes />
  ) : (
    <DeliveryFields value={draft} onChange={change} errors={errors} now={NOW} withMessage />
  );
}

describe('DeliveryFields (C08)', () => {
  it('as três modalidades, com a sala escolhida e os campos Bloco e Sala', () => {
    render(<Harness />);
    const group = screen.getByRole('radiogroup', { name: 'Como queres receber?' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Entrega na sala' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Ponto de encontro' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Combinar com o vendedor' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Bloco' })).toHaveAttribute('maxLength', '40');
    expect(screen.getByRole('textbox', { name: 'Sala' })).toHaveAttribute('maxLength', '40');
  });

  it('ponto de encontro pede «Onde?» com a dica; combinar não tem campos', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('radio', { name: 'Ponto de encontro' }));
    const where = screen.getByRole('textbox', { name: 'Onde?' });
    expect(where).toHaveAttribute('maxLength', '120');
    expect(where).toHaveAccessibleDescription(
      'Descreve um sítio fácil de encontrar dentro da universidade.',
    );
    await user.click(screen.getByRole('radio', { name: 'Combinar com o vendedor' }));
    expect(screen.queryByRole('textbox', { name: 'Onde?' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Bloco' })).not.toBeInTheDocument();
  });

  it('«Quando?» mostra o mais cedo possível, as meias-horas de Luanda e «Escolher outra hora»', () => {
    render(<Harness />);
    const when = screen.getByRole('combobox', { name: /Quando\?/ });
    const labels = Array.from((when as HTMLSelectElement).options).map((o) => o.textContent);
    expect(labels).toEqual([
      'O mais cedo possível',
      'Hoje, 11:00',
      'Hoje, 11:30',
      'Hoje, 12:00',
      'Hoje, 12:30',
      'Hoje, 13:00',
      'Hoje, 13:30',
      'Escolher outra hora',
    ]);
    expect(when).toHaveValue('');
  });

  it('escolher uma meia-hora passa o instante; «Escolher outra hora» abre «Hora, hoje»', async () => {
    const user = userEvent.setup();
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);
    const when = screen.getByRole('combobox', { name: /Quando\?/ });
    await user.selectOptions(when, 'Hoje, 12:00');
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ preferredAt: '2026-11-30T11:00:00.000Z', customTime: null }),
    );
    await user.selectOptions(when, 'Escolher outra hora');
    const time = screen.getByLabelText('Hora, hoje');
    expect(time).toHaveAttribute('type', 'time');
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ preferredAt: null, customTime: '' }),
    );
    expect(
      screen.getByText(
        'Mostramos as próximas 6 meias-horas, a partir de 30 minutos depois de agora.',
      ),
    ).toBeInTheDocument();
  });

  it('os erros ficam junto ao campo, com aria-invalid e aria-describedby', () => {
    render(
      <Harness errors={{ building: MESSAGES.buildingRequired, room: MESSAGES.roomRequired }} />,
    );
    const building = screen.getByRole('textbox', { name: 'Bloco' });
    expect(building).toHaveAttribute('aria-invalid', 'true');
    expect(building).toHaveAccessibleDescription('Escreve o bloco.');
    expect(screen.getByRole('textbox', { name: 'Sala' })).toHaveAccessibleDescription(
      'Escreve a sala.',
    );
  });

  it('observações no checkout e mensagem na proposta, até 280', () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByRole('textbox', { name: /Observações/ })).toHaveAttribute(
      'maxLength',
      '280',
    );
    unmount();
    render(<Harness variant="message" />);
    expect(screen.queryByRole('textbox', { name: /Observações/ })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Mensagem/ })).toHaveAttribute('maxLength', '280');
  });
});
