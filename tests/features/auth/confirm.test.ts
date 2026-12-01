import { describe, expect, it } from 'vitest';
import { parseConfirmFragment } from '@/features/auth/confirm';

describe('parseConfirmFragment', () => {
  it('aceita os tokens de type=signup e type=email', () => {
    for (const type of ['signup', 'email']) {
      expect(parseConfirmFragment(`#access_token=A&refresh_token=R&type=${type}`)).toEqual({
        kind: 'tokens',
        accessToken: 'A',
        refreshToken: 'R',
      });
    }
  });

  it('recusa os tokens de recuperação', () => {
    expect(parseConfirmFragment('#access_token=A&refresh_token=R&type=recovery')).toEqual({
      kind: 'none',
    });
  });

  it('error_code dá erro', () => {
    expect(
      parseConfirmFragment('#error=access_denied&error_code=otp_expired&error_description=x'),
    ).toEqual({ kind: 'error' });
  });

  it('sem fragmento dá none', () => {
    expect(parseConfirmFragment('')).toEqual({ kind: 'none' });
  });
});
