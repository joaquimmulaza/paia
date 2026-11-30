import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: null, loading: false }),
}));

import { PageShell } from '@/components/paia/PageShell';
import { renderRoutes } from '../utils/renderRoutes';

const mount = (el: React.ReactElement) => renderRoutes([{ path: '/', element: el }], '/');

// O jsdom não calcula camadas: verifica-se a classe. Sem z-index, um botão do conteúdo com
// `relative z-1` (o «Adicionar» do ProductCard) ficava desenhado por cima da navegação fixa.
describe('PageShell · barras fixas em baixo', () => {
  it('a navegação inferior fica numa camada acima do conteúdo', () => {
    mount(
      <PageShell header={null} nav="inicio">
        <p>conteúdo</p>
      </PageShell>,
    );
    const bar = screen.getByRole('navigation', { name: 'Navegação principal' }).parentElement!;
    expect(bar).toHaveClass('sticky', 'z-20');
  });

  it('a barra de ação fixa também', () => {
    mount(
      <PageShell header={null} footer={<button type="button">Enviar</button>}>
        <p>conteúdo</p>
      </PageShell>,
    );
    expect(screen.getByRole('button', { name: 'Enviar' }).parentElement).toHaveClass(
      'sticky',
      'z-20',
    );
  });
});
