import type { RecoveryFragment } from './recovery';

/** Lê o fragmento da ligação de confirmação (`#access_token=…&type=signup` ou `#error_code=…`). */
export function parseConfirmFragment(hash: string): RecoveryFragment {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  if (params.has('error') || params.has('error_code')) return { kind: 'error' };
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const type = params.get('type');
  if (accessToken && refreshToken && (type === 'signup' || type === 'email')) {
    return { kind: 'tokens', accessToken, refreshToken };
  }
  return { kind: 'none' };
}
