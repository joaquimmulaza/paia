import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';

function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetTitle>Entra para fazer o pedido</SheetTitle>
          <SheetDescription>Podes ver tudo sem conta.</SheetDescription>
          <button type="button">Entrar</button>
          <SheetClose />
        </SheetContent>
      </Sheet>
    </>
  );
}

describe('Sheet (p-sheet)', () => {
  it('é um diálogo modal com o título e a descrição associados', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog', { name: 'Entra para fazer o pedido' });
    expect(dialog).toHaveAccessibleDescription('Podes ver tudo sem conta.');
  });

  it('prende o foco lá dentro, fecha com Esc e devolve o foco a quem a abriu', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const opener = screen.getByRole('button', { name: 'Abrir' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.tab();
    await user.tab();
    await user.tab();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('«Fechar» tem nome, 44 px e fecha a folha', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    const close = screen.getByRole('button', { name: 'Fechar' });
    expect(close).toHaveClass('size-11');
    await user.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('o véu é o overlay ink a 60 % e a folha tem os cantos de 16 px em cima', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(document.querySelector('[data-slot="sheet-overlay"]')).toHaveClass('bg-overlay');
    expect(screen.getByRole('dialog')).toHaveClass('rounded-t-lg', 'border-t-2', 'border-ink');
  });
});
