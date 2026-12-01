import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { MESSAGES } from '@/lib/errors';
import { RpcError } from '@/lib/rpc';
import { renderRoutes } from '../../utils/renderRoutes';

const api = vi.hoisted(() => ({ createReport: vi.fn() }));
vi.mock('@/features/reports/api', () => api);
const auth = vi.hoisted(() => ({
  state: { session: null as null | { user: { id: string } }, loading: false },
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => auth.state }));

import { ReportButton } from '@/features/reports/ReportButton';

const SENT = 'Recebemos a tua denúncia. A equipa do PAIÁ vai analisá-la.';

function renderButton() {
  return renderRoutes(
    [
      {
        path: '/produto/:id',
        element: (
          <>
            <ReportButton
              audience="product"
              kind="product"
              id="p1"
              label="Denunciar produto"
              target="Fatia de bolo · Doces da Ana"
            />
            <Toaster />
          </>
        ),
      },
      { path: '/entrar', element: <p>Entrar</p> },
    ],
    '/produto/p1',
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.state = { session: { user: { id: 'u1' } }, loading: false };
});

describe('ReportButton e ReportSheet (R01, R02)', () => {
  it('sem sessão leva a entrar e volta à mesma página', async () => {
    auth.state = { session: null, loading: false };
    const user = userEvent.setup();
    const { router } = renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    expect(await screen.findByText('Entrar')).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?${new URLSearchParams({ voltar: '/produto/p1' })}`);
  });

  it('abre a folha com os motivos do produto, «Outro» no fim', async () => {
    const user = userEvent.setup();
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Denunciar produto' });
    expect(within(dialog).getByText(/Fatia de bolo · Doces da Ana/)).toBeInTheDocument();
    const radios = within(dialog).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label') ?? r.textContent)).toHaveLength(5);
    expect(within(dialog).getByRole('radio', { name: 'Outro' })).toBeInTheDocument();
  });

  it('enviar sem motivo mostra o erro, foca os motivos e não chama o servidor', async () => {
    const user = userEvent.setup();
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }));
    expect(within(dialog).getByText(MESSAGES.invalidReason)).toBeInTheDocument();
    expect(within(dialog).getAllByRole('radio')[0]).toHaveFocus();
    expect(api.createReport).not.toHaveBeenCalled();
  });

  it('«Outro» sem descrição mostra o erro no campo e foca-o', async () => {
    const user = userEvent.setup();
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Outro' }));
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }));
    const field = within(dialog).getByRole('textbox', { name: /Conta o que aconteceu/ });
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByText(MESSAGES.descriptionRequired)).toBeInTheDocument();
    expect(api.createReport).not.toHaveBeenCalled();
  });

  it('envia, fecha, mostra o aviso e devolve o foco ao botão', async () => {
    api.createReport.mockResolvedValue('rep1');
    const user = userEvent.setup();
    renderButton();
    const trigger = screen.getByRole('button', { name: 'Denunciar produto' });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Fora da validade ou estragado' }));
    await user.type(within(dialog).getByRole('textbox'), 'Data passada');
    expect(within(dialog).getByText('12 de 500')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }));
    expect(api.createReport).toHaveBeenCalledWith({
      kind: 'product',
      id: 'p1',
      reason: 'expired',
      description: 'Data passada',
    });
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('uma recusa do servidor fica num alerta dentro da folha, que continua aberta', async () => {
    api.createReport.mockRejectedValue(new RpcError(MESSAGES.alreadyReported, 'ALREADY_REPORTED'));
    const user = userEvent.setup();
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Produto não permitido' }));
    await user.click(within(dialog).getByRole('button', { name: 'Enviar denúncia' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(MESSAGES.alreadyReported);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('durante o envio o botão fica ocupado e não envia duas vezes', async () => {
    let resolve: (v: string) => void = () => {};
    api.createReport.mockReturnValue(new Promise<string>((r) => (resolve = r)));
    const user = userEvent.setup();
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Denunciar produto' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Produto não permitido' }));
    const send = within(dialog).getByRole('button', { name: 'Enviar denúncia' });
    await user.click(send);
    await user.click(send);
    expect(api.createReport).toHaveBeenCalledTimes(1);
    resolve('rep1');
    expect(await screen.findByText(SENT)).toBeInTheDocument();
  });
});
