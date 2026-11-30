import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (payload: unknown) => void;
interface FakeChannel {
  name: string;
  on: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  handler?: Handler;
}

const mocks = vi.hoisted(() => {
  const channels: FakeChannel[] = [];
  const channel = vi.fn((name: string) => {
    const ch: FakeChannel = {
      name,
      on: vi.fn((_type: string, _filter: unknown, handler: Handler) => {
        ch.handler = handler;
        return ch;
      }),
      subscribe: vi.fn(() => ch),
    };
    channels.push(ch);
    return ch;
  });
  return { channels, channel, removeChannel: vi.fn() };
});
vi.mock('@/lib/supabase', () => ({
  supabase: { channel: mocks.channel, removeChannel: mocks.removeChannel },
}));

import { useNotificationsRealtime } from '@/features/notifications/realtime';

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.channels.length = 0;
  client = new QueryClient();
});

describe('useNotificationsRealtime', () => {
  it('sem conta, não abre canal', () => {
    renderHook(() => useNotificationsRealtime(undefined), { wrapper });
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it('ouve só os INSERT das notificações da própria conta', () => {
    renderHook(() => useNotificationsRealtime('u1'), { wrapper });
    expect(mocks.channel).toHaveBeenCalledWith('notifications:u1');
    const ch = mocks.channels[0]!;
    expect(ch.on).toHaveBeenCalledTimes(1);
    expect(ch.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.u1' },
      expect.any(Function),
    );
    expect(ch.subscribe).toHaveBeenCalled();
  });

  it('cada notificação nova invalida as notificações e os pedidos', () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    renderHook(() => useNotificationsRealtime('u1'), { wrapper });
    mocks.channels[0]!.handler!({ new: { id: 'n1' } });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['orders'] });
  });

  it('ao trocar de conta remove o canal anterior e abre o da conta nova', () => {
    const { rerender } = renderHook(({ id }) => useNotificationsRealtime(id), {
      wrapper,
      initialProps: { id: 'u1' as string | undefined },
    });
    const first = mocks.channels[0]!;
    rerender({ id: 'u2' });
    expect(mocks.removeChannel).toHaveBeenCalledWith(first);
    expect(mocks.channel).toHaveBeenLastCalledWith('notifications:u2');
    rerender({ id: undefined });
    expect(mocks.removeChannel).toHaveBeenLastCalledWith(mocks.channels[1]);
    expect(mocks.channel).toHaveBeenCalledTimes(2);
  });

  it('ao sair remove o canal', () => {
    const { unmount } = renderHook(() => useNotificationsRealtime('u1'), { wrapper });
    unmount();
    expect(mocks.removeChannel).toHaveBeenCalledWith(mocks.channels[0]);
  });
});
