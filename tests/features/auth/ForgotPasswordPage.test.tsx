import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));
vi.mock('@/features/auth/api', () => api);

import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { renderRoutes } from '../../utils/renderRoutes';

function mount() {
  return renderRoutes(
    [
      { path: '/esqueci', element: <ForgotPasswordPage /> },
      { path: '/entrar', element: <p>Página de entrar</p> },
    ],
    '/esqueci',
  );
}

async function ask(user: ReturnType<typeof userEvent.setup>, email = 'Ana@Exemplo.test') {
  await user.type(await screen.findByLabelText('Email'), email);
  await user.click(screen.getByRole('button', { name: 'Enviar ligação' }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ForgotPasswordPage (K01b)', () => {
  it('tem o título, um só h1 e o título da página', async () => {
    mount();
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent('Recuperar a palavra-passe');
    expect(h1.querySelector('mark')).toHaveTextContent('palavra-passe');
    expect(document.title).toBe('Recuperar a palavra-passe · PAIÁ');
  });

  it('email inválido mostra o erro e não envia', async () => {
    const user = userEvent.setup({ delay: null });
    mount();
    await ask(user, 'não-é-email');
    expect(await screen.findByText('Indica um email válido.')).toBeInTheDocument();
    expect(api.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('pede a ligação com o email normalizado e mostra a confirmação', async () => {
    const user = userEvent.setup({ delay: null });
    api.requestPasswordReset.mockResolvedValue(undefined);
    mount();
    await ask(user);
    expect(api.requestPasswordReset).toHaveBeenCalledWith('ana@exemplo.test');
    const heading = await screen.findByRole('heading', { level: 1, name: 'Vê o teu email' });
    expect(heading).toHaveFocus();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Se houver uma conta com este email, enviámos uma ligação/),
    ).toBeInTheDocument();
  });

  it('um erro de limite ou de rede mostra o erro e mantém o formulário', async () => {
    const user = userEvent.setup({ delay: null });
    api.requestPasswordReset.mockRejectedValue(new Error('Pediste muitas ligações.'));
    mount();
    await ask(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Pediste muitas ligações.');
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('«Enviar outra vez» volta a pedir a ligação', async () => {
    const user = userEvent.setup({ delay: null });
    api.requestPasswordReset.mockResolvedValue(undefined);
    mount();
    await ask(user);
    await user.click(await screen.findByRole('button', { name: 'Enviar outra vez' }));
    expect(api.requestPasswordReset).toHaveBeenCalledTimes(2);
    expect(api.requestPasswordReset).toHaveBeenLastCalledWith('ana@exemplo.test');
  });

  it('«Voltar a entrar» vai para /entrar', async () => {
    mount();
    expect(await screen.findByRole('link', { name: 'Voltar a entrar' })).toHaveAttribute(
      'href',
      '/entrar',
    );
  });
});
