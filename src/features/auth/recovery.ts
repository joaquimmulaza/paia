/** Lê o fragmento da ligação de recuperação (`#access_token=…&refresh_token=…&type=recovery` ou `#error_code=…`). */
export type RecoveryFragment =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'error' }
  | { kind: 'none' };

export function parseRecoveryFragment(hash: string): RecoveryFragment {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  if (params.has('error') || params.has('error_code')) return { kind: 'error' };
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken && params.get('type') === 'recovery') {
    return { kind: 'tokens', accessToken, refreshToken };
  }
  return { kind: 'none' };
}
