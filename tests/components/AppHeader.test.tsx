import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppHeader } from '@/components/paia/AppHeader';

describe('AppHeader · logótipo (s-logo)', () => {
  it('usa o logótipo recortado e transparente, com 32 px de altura', () => {
    render(
      <MemoryRouter>
        <AppHeader logo />
      </MemoryRouter>,
    );
    const logo = screen.getByRole('img', { name: 'PAIÁ' });
    // O ficheiro antigo tinha quase metade da altura em margem branca: a marca ficava com ~14 px.
    expect(logo).toHaveAttribute('src', '/paia-logo.png');
    expect(logo).toHaveClass('h-8');
    expect(logo.className).not.toMatch(/mix-blend/);
  });
});
