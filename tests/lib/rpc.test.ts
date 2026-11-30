import { describe, expect, it } from 'vitest';
import { MESSAGES } from '@/lib/errors';
import { exec, RpcError, rpcErrorCode, send } from '@/lib/rpc';

describe('rpcErrorCode', () => {
  it('o código é a mensagem do P0001 e o detail vem de `details`', () => {
    expect(
      rpcErrorCode({ message: 'OUT_OF_STOCK', code: 'P0001', details: 'p-1', hint: null }),
    ).toEqual({ code: 'OUT_OF_STOCK', detail: 'p-1' });
  });

  it('22P02 (um uuid mal formado) é «não encontrado»', () => {
    expect(rpcErrorCode({ message: 'invalid input syntax for type uuid', code: '22P02' })).toEqual({
      code: 'NOT_FOUND',
      detail: null,
    });
  });

  it('texto técnico não passa como código', () => {
    expect(
      rpcErrorCode({ message: 'duplicate key value violates unique constraint', code: '23505' }),
    ).toEqual({ code: 'UNKNOWN', detail: null });
  });
});

describe('exec e send', () => {
  it('devolvem a resposta quando não há erro', async () => {
    expect(await exec(() => Promise.resolve({ data: 7, error: null }))).toBe(7);
    expect((await send(() => Promise.resolve({ data: null, count: 3, error: null }))).count).toBe(
      3,
    );
  });

  it('um erro da base vira RpcError com o texto PT-AO, o código e o detail', async () => {
    const err = await exec(() =>
      Promise.resolve({ data: null, error: { message: 'NOT_ALLOWED', details: 'x' } }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ message: MESSAGES.notAllowed, code: 'NOT_ALLOWED', detail: 'x' });
  });

  it('no contexto do pedido usa os textos do pedido', async () => {
    await expect(
      exec(
        () => Promise.resolve({ data: null, error: { message: 'INVALID_TRANSITION' } }),
        'order',
      ),
    ).rejects.toThrow('Este pedido mudou. Atualizámos o estado.');
  });

  it('uma falha de rede vira o texto genérico, com o código NETWORK', async () => {
    const err = await exec(() => Promise.reject(new TypeError('Failed to fetch'))).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ message: MESSAGES.generic, code: 'NETWORK', detail: null });
  });
});
