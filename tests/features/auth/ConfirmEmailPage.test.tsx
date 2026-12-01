import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  startRecoverySession: vi.fn(),
  hasSession: vi.fn(),
}));
vi.mock('@/features/auth/api', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { ConfirmEmailPage } from '@/features/auth/ConfirmEmailPage';
import { renderRoutes } from '../../utils/renderRoutes';

function mount(hash = '') {
  window.history.replaceState(null, '', `/confirmar${hash}`);
  return renderRoutes(
    [
      { path: '/confirmar', element: <ConfirmEmailPage /> },
      { path: '/', element: <p>Início</p> },
      { path: '/entrar', element: <p>Página de entrada</p> },
    ],
    `/confirmar${hash}`,
  );
}

const TOKENS = '#access_token=AAA&refresh_token=RRR&type=signup&expires_in=3600';
const EXPIRED =
  '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid';

beforeEach(() => {
  vi.clearAllMocks();
  api.hasSession.mockResolvedValue(false);
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('ConfirmEmailPage (/confirmar, K02c)', () => {
  it('com tokens abre a sessão, limpa o URL, avisa e vai para o Início', async () => {
    api.startRecoverySession.mockResolvedValue(undefined);
    const { router } = mount(TOKENS);
    expect(await screen.findByText('Início')).toBeInTheDocument();
    expect(api.startRecoverySession).toHaveBeenCalledWith('AAA', 'RRR');
    expect(toast.success).toHaveBeenCalledWith('Email confirmado. Já entraste.', expect.anything());
    expect(router.state.location.pathname).toBe('/');
    expect(window.location.href).not.toContain('AAA');
  });

  it('error_code=otp_expired mostra o K02c com foco no título e «Entrar»', async () => {
    const user = userEvent.setup({ delay: null });
    mount(EXPIRED);
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Esta ligação já não serve',
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(
      screen.getByText(
        'Se já confirmaste o email, entra. Se não, entra com o teu email e pede outra ligação.',
      ),
    ).toBeInTheDocument();
    expect(api.startRecoverySession).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    await user.click(screen.getByRole('link', { name: 'Entrar' }));
    expect(await screen.findByText('Página de entrada')).toBeInTheDocument();
  });

  it('tokens que o GoTrue recusa mostram o K02c e o URL fica limpo', async () => {
    api.startRecoverySession.mockRejectedValue(new Error('x'));
    mount(TOKENS);
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
    expect(window.location.hash).toBe('');
  });

  it('sem fragmento e já com sessão vai para o Início sem aviso', async () => {
    api.hasSession.mockResolvedValue(true);
    mount();
    expect(await screen.findByText('Início')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('sem fragmento e sem sessão mostra o K02c', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
  });

  it('os tokens de recuperação não abrem sessão aqui', async () => {
    mount('#access_token=AAA&refresh_token=RRR&type=recovery');
    expect(await screen.findByRole('heading', { name: 'Esta ligação já não serve' })).toBeVisible();
    expect(api.startRecoverySession).not.toHaveBeenCalled();
  });
});
