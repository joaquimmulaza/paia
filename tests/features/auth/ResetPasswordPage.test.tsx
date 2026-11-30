import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  startRecoverySession: vi.fn(),
  hasRecoverySession: vi.fn(),
  updatePassword: vi.fn(),
}));
vi.mock('@/features/auth/api', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { renderRoutes } from '../../utils/renderRoutes';

function mount(hash = '') {
  window.history.replaceState(null, '', `/recuperar${hash}`);
  return renderRoutes(
    [
      { path: '/recuperar', element: <ResetPasswordPage /> },
      { path: '/', element: <p>Início</p> },
      { path: '/esqueci', element: <p>Página esqueci</p> },
    ],
    `/recuperar${hash}`,
  );
}

const TOKENS = '#access_token=AAA&refresh_token=RRR&type=recovery&expires_in=3600';

beforeEach(() => {
  vi.clearAllMocks();
  api.hasRecoverySession.mockResolvedValue(false);
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('ResetPasswordPage (K01c)', () => {
  it('o fragmento com tokens chama setSession e limpa o URL', async () => {
    api.startRecoverySession.mockResolvedValue(undefined);
    mount(TOKENS);
    expect(await screen.findByLabelText('Palavra-passe nova')).toBeInTheDocument();
    expect(api.startRecoverySession).toHaveBeenCalledWith('AAA', 'RRR');
    expect(window.location.hash).toBe('');
    expect(window.location.href).not.toContain('AAA');
  });

  it('limpa o URL mesmo quando a sessão falha, e mostra o estado expirado', async () => {
    api.startRecoverySession.mockRejectedValue(new Error('x'));
    mount(TOKENS);
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
    expect(window.location.hash).toBe('');
  });

  it('o fragmento error_code=otp_expired mostra o estado expirado', async () => {
    mount('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
    expect(api.startRecoverySession).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    expect(screen.getByRole('link', { name: 'Pedir nova ligação' })).toHaveAttribute(
      'href',
      '/esqueci',
    );
    expect(screen.getByRole('link', { name: 'Voltar a entrar' })).toHaveAttribute(
      'href',
      '/entrar',
    );
  });

  it('sem fragmento nem sessão mostra o estado expirado', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
  });

  it('sem fragmento e com sessão que não é de recuperação mostra a vista expirada', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
    expect(api.hasRecoverySession).toHaveBeenCalled();
  });

  it('sem fragmento mas com sessão de recuperação mostra o formulário, com foco no título', async () => {
    api.hasRecoverySession.mockResolvedValue(true);
    mount();
    expect(await screen.findByLabelText('Palavra-passe nova')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('uma palavra-passe de 7 caracteres mostra «Pelo menos 8 caracteres.»', async () => {
    const user = userEvent.setup({ delay: null });
    api.startRecoverySession.mockResolvedValue(undefined);
    mount(TOKENS);
    await user.type(await screen.findByLabelText('Palavra-passe nova'), 'abc1234');
    await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
    expect(await screen.findByText('Pelo menos 8 caracteres.')).toBeInTheDocument();
    expect(api.updatePassword).not.toHaveBeenCalled();
  });

  it('sucesso: avisa e vai para o Início', async () => {
    const user = userEvent.setup({ delay: null });
    api.startRecoverySession.mockResolvedValue(undefined);
    api.updatePassword.mockResolvedValue(undefined);
    const { router } = mount(TOKENS);
    await user.type(await screen.findByLabelText('Palavra-passe nova'), 'nova-palavra-1');
    await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(api.updatePassword).toHaveBeenCalledWith('nova-palavra-1');
    expect(toast.success).toHaveBeenCalledWith('Palavra-passe mudada. Já entraste.', {
      duration: 4000,
    });
  });

  it('current_password_required/reauthentication_needed mostram a vista expirada', async () => {
    const user = userEvent.setup({ delay: null });
    api.startRecoverySession.mockResolvedValue(undefined);
    api.updatePassword.mockRejectedValue(
      Object.assign(new Error('Esta ligação já não serve.'), { code: 'link_expired' }),
    );
    mount(TOKENS);
    await user.type(await screen.findByLabelText('Palavra-passe nova'), 'nova-palavra-1');
    await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
    const h1 = await screen.findByRole('heading', { name: 'Esta ligação já não serve' });
    expect(h1).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Pedir nova ligação' })).toHaveAttribute(
      'href',
      '/esqueci',
    );
  });

  it('a vista expirada não é um alerta e leva o foco para o título', async () => {
    mount();
    const h1 = await screen.findByRole('heading', { name: 'Esta ligação já não serve' });
    expect(h1).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('erro ao guardar mostra o alerta e mantém o formulário', async () => {
    const user = userEvent.setup({ delay: null });
    api.startRecoverySession.mockResolvedValue(undefined);
    api.updatePassword.mockRejectedValue(new Error('Escolhe outra palavra-passe.'));
    mount(TOKENS);
    await user.type(await screen.findByLabelText('Palavra-passe nova'), 'nova-palavra-1');
    await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolhe outra palavra-passe.');
  });

  it('o botão Mostrar revela a palavra-passe', async () => {
    const user = userEvent.setup({ delay: null });
    api.startRecoverySession.mockResolvedValue(undefined);
    mount(TOKENS);
    const input = await screen.findByLabelText('Palavra-passe nova');
    await user.click(screen.getByRole('button', { name: 'Mostrar palavra-passe' }));
    expect(input).toHaveAttribute('type', 'text');
  });
});
