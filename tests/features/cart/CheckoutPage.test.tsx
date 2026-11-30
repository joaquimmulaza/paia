import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutError } from '@/features/cart/api';
import { MESSAGES } from '@/lib/errors';
import { formatKz } from '@/lib/format';
import { NETWORK, RpcError } from '@/lib/rpc';
import { renderRoutes } from '../../utils/renderRoutes';
import { BLOCO, line, twoStoreCart } from './fixtures';

const api = vi.hoisted(() => ({
  getMyCart: vi.fn(),
  addToCart: vi.fn(),
  setCartQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  createCheckout: vi.fn(),
}));
vi.mock('@/features/cart/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/cart/api')>()),
  ...api,
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

import { CheckoutPage } from '@/features/cart/CheckoutPage';

function renderCheckout() {
  return renderRoutes(
    [
      { path: '/checkout/entrega', element: <CheckoutPage /> },
      { path: '/carrinho', element: <p>Página Carrinho</p> },
      { path: '/pedidos', element: <p>Página Pedidos</p> },
      { path: '/pedidos/enviados/:grupo', element: <p>Página Enviados</p> },
      { path: '/', element: <p>Página Início</p> },
    ],
    '/checkout/entrega',
  );
}

const productError = (code: 'OUT_OF_STOCK' | 'PRODUCT_UNAVAILABLE' | 'PRICE_CHANGED', id: string) =>
  new CheckoutError(new RpcError('x', code, id));

/** Preenche o bloco e a sala da loja da Ana e o ponto de encontro dos Salgados. */
async function fill(user: ReturnType<typeof userEvent.setup>) {
  const ana = await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(4200)}` });
  await user.type(within(ana).getByRole('textbox', { name: 'Bloco' }), 'B');
  await user.type(within(ana).getByRole('textbox', { name: 'Sala' }), '12');
  const bloco = screen.getByRole('region', { name: `Salgados do Bloco · ${formatKz(500)}` });
  await user.click(within(bloco).getByRole('radio', { name: 'Ponto de encontro' }));
  await user.type(within(bloco).getByRole('textbox', { name: 'Onde?' }), 'Cantina');
}

const send = () => screen.getByRole('button', { name: /^Enviar|A enviar/ });

let uuid: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  // 10:05 em Luanda: as meias-horas não dependem da hora a que os testes correm.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-30T09:05:00Z'));
  let n = 0;
  uuid = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
    n += 1;
    return `00000000-0000-4000-8000-00000000000${n}` as `${string}-${string}-${string}-${string}-${string}`;
  });
  api.getMyCart.mockResolvedValue(twoStoreCart());
  api.createCheckout.mockResolvedValue('g1');
});

afterEach(() => {
  vi.useRealTimers();
  uuid.mockRestore();
});

describe('CheckoutPage (C08), o ecrã', () => {
  it('«Entrega», passo 2 de 2, uma secção por loja com o subtotal e os produtos', async () => {
    renderCheckout();
    expect(screen.getByRole('heading', { level: 1, name: 'Entrega' })).toBeInTheDocument();
    expect(screen.getByText('Passo 2 de 2')).toBeInTheDocument();
    const ana = await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(4200)}` });
    expect(within(ana).getByText('2 produtos')).toBeInTheDocument();
    const bloco = screen.getByRole('region', { name: `Salgados do Bloco · ${formatKz(500)}` });
    expect(within(bloco).getByText('1 produto')).toBeInTheDocument();
    expect(screen.getByText('Total · 2 pedidos')).toBeInTheDocument();
    expect(send()).toHaveTextContent('Enviar 2 pedidos');
    expect(screen.getByRole('link', { name: 'Voltar ao carrinho' })).toHaveAttribute(
      'href',
      '/carrinho',
    );
  });

  it('uma só loja: «Enviar 1 pedido»', async () => {
    api.getMyCart.mockResolvedValue([line()]);
    renderCheckout();
    expect(await screen.findByRole('button', { name: 'Enviar 1 pedido' })).toBeInTheDocument();
  });

  it('com produtos por corrigir, volta ao carrinho', async () => {
    api.getMyCart.mockResolvedValue([line({ available: false, unitPriceKz: null, stock: null })]);
    renderCheckout();
    expect(await screen.findByText('Página Carrinho')).toBeInTheDocument();
  });
});

describe('CheckoutPage (C08), o envio', () => {
  it('valida antes de enviar: os erros ficam junto ao campo e o foco vai para o primeiro', async () => {
    const user = userEvent.setup();
    renderCheckout();
    const ana = await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(4200)}` });
    await user.click(send());
    const building = within(ana).getByRole('textbox', { name: 'Bloco' });
    expect(building).toHaveAccessibleDescription('Escreve o bloco.');
    expect(building).toHaveFocus();
    expect(within(ana).getByRole('textbox', { name: 'Sala' })).toHaveAccessibleDescription(
      'Escreve a sala.',
    );
    expect(api.createCheckout).not.toHaveBeenCalled();
  });

  it('envia o request_id gerado ao abrir e o total esperado de cada loja; depois abre o C09', async () => {
    const user = userEvent.setup();
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(api.createCheckout).toHaveBeenCalledTimes(1);
    expect(api.createCheckout).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001', [
      {
        storeId: 's-ana',
        expectedTotalKz: 4200,
        mode: 'classroom',
        building: 'B',
        room: '12',
        meetingPoint: null,
        preferredAt: null,
        notes: null,
      },
      {
        storeId: BLOCO.storeId,
        expectedTotalKz: 500,
        mode: 'meeting_point',
        building: null,
        room: null,
        meetingPoint: 'Cantina',
        preferredAt: null,
        notes: null,
      },
    ]);
    expect(await screen.findByText('Página Enviados')).toBeInTheDocument();
  });

  it('a hora e as observações vão no envio', async () => {
    const user = userEvent.setup();
    api.getMyCart.mockResolvedValue([line()]);
    renderCheckout();
    const ana = await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(3000)}` });
    await user.click(within(ana).getByRole('radio', { name: 'Combinar com o vendedor' }));
    await user.selectOptions(
      within(ana).getByRole('combobox', { name: /Quando\?/ }),
      'Hoje, 12:00',
    );
    await user.type(within(ana).getByRole('textbox', { name: /Observações/ }), 'Perto da janela');
    await user.click(send());
    expect(api.createCheckout).toHaveBeenCalledWith(expect.any(String), [
      expect.objectContaining({
        mode: 'arrange',
        preferredAt: '2026-11-30T11:00:00.000Z',
        notes: 'Perto da janela',
      }),
    ]);
  });

  it('fica a carregar durante o envio: um segundo toque não envia outra vez', async () => {
    const user = userEvent.setup();
    let resolve: (id: string) => void = () => {};
    api.createCheckout.mockImplementation(() => new Promise<string>((r) => (resolve = r)));
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(send()).toHaveAttribute('aria-busy', 'true');
    expect(send()).toBeDisabled();
    expect(send()).toHaveTextContent('A enviar…');
    await user.click(send());
    expect(api.createCheckout).toHaveBeenCalledTimes(1);
    resolve('g1');
    expect(await screen.findByText('Página Enviados')).toBeInTheDocument();
  });

  it('depois de uma falha de rede, a mensagem genérica e o mesmo request_id ao repetir', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK));
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.generic);
    await user.click(send());
    await waitFor(() => expect(api.createCheckout).toHaveBeenCalledTimes(2));
    const [first, second] = api.createCheckout.mock.calls.map((c) => c[0]);
    expect(second).toBe(first);
    expect(uuid).toHaveBeenCalledTimes(1);
  });

  it('o request_id sobrevive a recarregar a página com o mesmo carrinho', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK));
    const first = renderCheckout();
    await fill(user);
    await user.click(send());
    await screen.findByRole('alert');
    first.unmount();
    renderCheckout();
    await fill(user);
    await user.click(send());
    await waitFor(() => expect(api.createCheckout).toHaveBeenCalledTimes(2));
    expect(api.createCheckout.mock.calls[1]?.[0]).toBe(api.createCheckout.mock.calls[0]?.[0]);
  });

  it('CART_EMPTY depois de um envio que pode ter passado: aponta para «Os meus pedidos»', async () => {
    const user = userEvent.setup();
    api.createCheckout
      .mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK))
      .mockRejectedValueOnce(new RpcError(MESSAGES.cartEmpty, 'CART_EMPTY'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    await screen.findByRole('alert');
    await user.click(send());
    expect(await screen.findByText(MESSAGES.cartEmptyAfterSend)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Os meus pedidos' })).toHaveAttribute(
      'href',
      '/pedidos',
    );
  });

  it('INVALID_TIME: volta a oferecer as horas, com «O mais cedo possível» escolhido', async () => {
    const user = userEvent.setup();
    api.getMyCart.mockResolvedValue([line()]);
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.invalidTime, 'INVALID_TIME'));
    renderCheckout();
    const ana = await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(3000)}` });
    await user.click(within(ana).getByRole('radio', { name: 'Combinar com o vendedor' }));
    const when = within(ana).getByRole('combobox', { name: /Quando\?/ });
    await user.selectOptions(when, 'Hoje, 11:00');
    // O tempo passa enquanto o comprador hesita (10:40 em Luanda); o servidor recusa a hora.
    vi.setSystemTime(new Date('2026-11-30T09:40:00Z'));
    await user.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.invalidTime);
    expect(when).toHaveValue('');
    const labels = Array.from((when as HTMLSelectElement).options).map((o) => o.textContent);
    expect(labels[1]).toBe('Hoje, 11:30');
  });

  it('um erro de negócio (limite) mostra o texto e gera outro request_id', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.rateLimited, 'RATE_LIMITED'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.rateLimited);
    await user.click(send());
    await waitFor(() => expect(api.createCheckout).toHaveBeenCalledTimes(2));
    expect(api.createCheckout.mock.calls[1]?.[0]).not.toBe(api.createCheckout.mock.calls[0]?.[0]);
  });
});

/** O S02 é uma região com o título; não é um alerta (o foco no título já o anuncia). */
const s02 = () =>
  screen.findByRole('region', { name: /^(O preço mudou|Não conseguimos enviar o pedido)$/ });

describe('CheckoutPage, S02', () => {
  it('o S02 tem só o «Voltar» no cabeçalho, o foco no título e nenhum alerta', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(productError('OUT_OF_STOCK', 'p-past'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    const region = await s02();
    expect(within(region).getByRole('heading', { level: 1 })).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Voltar ao carrinho' })).toBeInTheDocument();
    expect(within(header).queryByRole('heading')).not.toBeInTheDocument();
    expect(within(header).queryByText('Passo 2 de 2')).not.toBeInTheDocument();
  });

  it('OUT_OF_STOCK: «Não conseguimos enviar o pedido» com o nome, e o carrinho volta a ser lido', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(productError('OUT_OF_STOCK', 'p-past'));
    renderCheckout();
    await fill(user);
    const reads = api.getMyCart.mock.calls.length;
    await user.click(send());
    const alert = await s02();
    expect(
      within(alert).getByRole('heading', { name: 'Não conseguimos enviar o pedido' }),
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent(MESSAGES.outOfStock('Pastéis de carne (3)'));
    await waitFor(() => expect(api.getMyCart.mock.calls.length).toBeGreaterThan(reads));
    await user.click(within(alert).getByRole('link', { name: 'Rever o carrinho' }));
    expect(await screen.findByText('Página Carrinho')).toBeInTheDocument();
  });

  it('PRODUCT_UNAVAILABLE: diz que o produto já não está à venda', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(productError('PRODUCT_UNAVAILABLE', 'p-brig'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(await s02()).toHaveTextContent('Brigadeiros (6) já não está à venda.');
  });

  it('PRICE_CHANGED nomeia o produto cujo preço mudou no carrinho relido, não o do servidor', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(productError('PRICE_CHANGED', 'p-bolo'));
    renderCheckout();
    await fill(user);
    const changed = twoStoreCart().map((l) =>
      l.productId === 'p-brig' ? { ...l, unitPriceKz: 1400 } : l,
    );
    api.getMyCart.mockResolvedValue(changed);
    await user.click(send());
    const alert = await s02();
    expect(within(alert).getByRole('heading', { name: 'O preço mudou' })).toBeInTheDocument();
    expect(alert).toHaveTextContent(MESSAGES.priceChanged('Brigadeiros (6)'));
    expect(alert).toHaveTextContent(
      'Ainda não enviámos nenhum pedido. O carrinho já mostra o preço novo.',
    );
    expect(within(alert).getByRole('link', { name: 'Rever o carrinho' })).toBeInTheDocument();
  });

  it('PRICE_CHANGED sem diferença visível usa a frase sem nome', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(productError('PRICE_CHANGED', 'p-bolo'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    expect(await s02()).toHaveTextContent(MESSAGES.priceChanged());
  });

  it('um carrinho relido com outro preço (depois de uma falha de rede) mostra o S02 antes de outro envio', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK));
    renderCheckout();
    await fill(user);
    api.getMyCart.mockResolvedValue(
      twoStoreCart().map((l) => (l.productId === 'p-brig' ? { ...l, unitPriceKz: 1400 } : l)),
    );
    await user.click(send());
    const region = await s02();
    expect(within(region).getByRole('heading', { name: 'O preço mudou' })).toBeInTheDocument();
    expect(region).toHaveTextContent(MESSAGES.priceChanged('Brigadeiros (6)'));
    expect(api.createCheckout).toHaveBeenCalledTimes(1);
  });
});

describe('CheckoutPage, o carrinho do C08 fica fixo', () => {
  it('os totais e o expected_total_kz vêm do carrinho lido ao abrir, não de uma releitura', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderCheckout();
    await fill(user);
    // Outra releitura muda só a quantidade (sem mudar preços): o C08 continua com o que mostrou.
    act(() => {
      queryClient.setQueryData(
        ['cart'],
        twoStoreCart().map((l) => (l.productId === 'p-bolo' ? { ...l, quantity: 5 } : l)),
      );
    });
    expect(
      screen.getByRole('region', { name: `Doces da Ana · ${formatKz(4200)}` }),
    ).toBeInTheDocument();
    await user.click(send());
    expect(api.createCheckout.mock.calls[0]?.[1]?.[0]).toMatchObject({ expectedTotalKz: 4200 });
  });

  it('o carrinho do C08 não volta a ser lido ao voltar ao separador', async () => {
    renderCheckout();
    await screen.findByRole('region', { name: `Doces da Ana · ${formatKz(4200)}` });
    const reads = api.getMyCart.mock.calls.length;
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(api.getMyCart.mock.calls.length).toBe(reads);
    focusManager.setFocused(undefined);
  });
});

describe('CheckoutPage, request_id antigo', () => {
  it('depois de uma falha de rede com o carrinho já vazio, apaga o id: um carrinho novo igual usa outro', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK));
    const first = renderCheckout();
    await fill(user);
    api.getMyCart.mockResolvedValue([]);
    await user.click(send());
    expect(await screen.findByText(MESSAGES.cartEmptyAfterSend)).toBeInTheDocument();
    expect(sessionStorage.getItem('paia:checkout-request')).toBeNull();
    first.unmount();

    api.getMyCart.mockResolvedValue(twoStoreCart());
    renderCheckout();
    await fill(user);
    await user.click(send());
    await waitFor(() => expect(api.createCheckout).toHaveBeenCalledTimes(2));
    expect(api.createCheckout.mock.calls[1]?.[0]).not.toBe(api.createCheckout.mock.calls[0]?.[0]);
  });

  it('um id guardado há mais de 30 minutos não é reutilizado', async () => {
    const user = userEvent.setup();
    api.createCheckout.mockRejectedValueOnce(new RpcError(MESSAGES.generic, NETWORK));
    const first = renderCheckout();
    await fill(user);
    await user.click(send());
    await screen.findByRole('alert');
    first.unmount();
    vi.setSystemTime(new Date('2026-11-30T09:40:00Z'));
    renderCheckout();
    await fill(user);
    await user.click(send());
    await waitFor(() => expect(api.createCheckout).toHaveBeenCalledTimes(2));
    expect(api.createCheckout.mock.calls[1]?.[0]).not.toBe(api.createCheckout.mock.calls[0]?.[0]);
  });
});
