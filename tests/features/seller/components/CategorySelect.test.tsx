import { render, screen } from '@testing-library/react';
import { createRef, type RefObject } from 'react';
import { describe, expect, it } from 'vitest';
import { CategorySelect } from '@/features/seller/components/form-ui';

const CATS = [
  { id: 'c1', name: 'Doces', slug: 'doces', position: 0 },
  { id: 'c2', name: 'Salgados', slug: 'salgados', position: 1 },
];

const base = {
  id: 'cat',
  selectRef: createRef<HTMLSelectElement>() as RefObject<HTMLSelectElement>,
  categories: CATS,
  onChange: () => {},
  invalid: false,
  describedBy: undefined,
};

describe('CategorySelect', () => {
  it('uma categoria escondida pela equipa continua escolhida (F4b2)', () => {
    render(<CategorySelect {...base} value="escondida" />);
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('escondida');
    expect(
      screen.getByRole('option', { name: 'Categoria atual (escondida pela equipa)' }),
    ).toHaveProperty('selected', true);
  });

  it('sem valor, pede para escolher', () => {
    render(<CategorySelect {...base} value="" />);
    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(
      screen.queryByRole('option', { name: 'Categoria atual (escondida pela equipa)' }),
    ).toBeNull();
  });
});
