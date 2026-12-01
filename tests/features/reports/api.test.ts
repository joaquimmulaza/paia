import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import { createReport } from '@/features/reports/api';
import { MESSAGES } from '@/lib/errors';

const ok = (data: unknown) => ({ data, error: null });
const fail = (message: string) => ({ data: null, error: { message, code: 'P0001' } });

beforeEach(() => vi.resetAllMocks());

describe('createReport', () => {
  it('envia o alvo, o motivo e a descrição e devolve o id', async () => {
    mocks.rpc.mockResolvedValue(ok('rep1'));
    const id = await createReport({
      kind: 'product',
      id: 'p1',
      reason: 'expired',
      description: ' Passado ',
    });
    expect(mocks.rpc).toHaveBeenCalledWith('create_report', {
      p_kind: 'product',
      p_id: 'p1',
      p_reason: 'expired',
      p_description: ' Passado ',
    });
    expect(id).toBe('rep1');
  });

  it('uma descrição vazia não é enviada (fica null na base)', async () => {
    mocks.rpc.mockResolvedValue(ok('rep1'));
    await createReport({ kind: 'order', id: 'o1', reason: 'quality', description: '  ' });
    expect(mocks.rpc).toHaveBeenCalledWith('create_report', {
      p_kind: 'order',
      p_id: 'o1',
      p_reason: 'quality',
      p_description: undefined,
    });
  });

  it.each([
    ['RATE_LIMITED', MESSAGES.reportRateLimited],
    ['ALREADY_REPORTED', MESSAGES.alreadyReported],
    ['NOT_FOUND', MESSAGES.reportTargetGone],
    ['NOT_ALLOWED', MESSAGES.reportNotAllowed],
    ['DESCRIPTION_REQUIRED', MESSAGES.descriptionRequired],
  ])('%s usa o texto das denúncias', async (code, text) => {
    mocks.rpc.mockResolvedValue(fail(code));
    await expect(
      createReport({ kind: 'store', id: 's1', reason: 'scam', description: null }),
    ).rejects.toMatchObject({ code, message: text });
  });
});
