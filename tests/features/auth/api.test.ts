import { beforeEach, describe, expect, it, vi } from 'vitest';

const { auth, rpc } = vi.hoisted(() => ({
  auth: {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    setSession: vi.fn(),
    getSession: vi.fn(),
    updateUser: vi.fn(),
    resend: vi.fn(),
  },
  rpc: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({ supabase: { auth, rpc } }));

import {
  getMyProfile,
  hasRecoverySession,
  hasSession,
  LINK_EXPIRED,
  requestPasswordReset,
  resendConfirmation,
  signIn,
  signOut,
  signUp,
  startRecoverySession,
  updatePassword,
} from '@/features/auth/api';
import type { SignUpInput } from '@/features/auth/schemas';

const student: SignUpInput = {
  fullName: 'Maria da Silva',
  email: 'maria@example.com',
  phone: '912345678',
  password: 'segredo123',
  affiliation: 'student',
  academic: { course: 'Gestão', curricularYear: '2.º ano', shift: 'Manhã', classGroup: 'A' },
  termsAccepted: true,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('signUp', () => {
  it('envia os metadados em snake_case', async () => {
    auth.signUp.mockResolvedValue({ error: null });
    await signUp(student);
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'maria@example.com',
      password: 'segredo123',
      options: {
        data: {
          full_name: 'Maria da Silva',
          phone: '912345678',
          affiliation: 'student',
          terms_accepted: true,
          academic: {
            course: 'Gestão',
            curricular_year: '2.º ano',
            shift: 'Manhã',
            class_group: 'A',
          },
        },
        emailRedirectTo: `${window.location.origin}/confirmar`,
      },
    });
  });

  it('sem sessão (confirmação de email ligada) devolve «confirm-email»', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [{ id: 'i' }] }, session: null },
      error: null,
    });
    await expect(signUp(student)).resolves.toBe('confirm-email');
  });

  it('com sessão (confirmação desligada) devolve «signed-in»', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [{ id: 'i' }] }, session: { access_token: 't' } },
      error: null,
    });
    await expect(signUp(student)).resolves.toBe('signed-in');
  });

  it('não envia academic para professores', async () => {
    auth.signUp.mockResolvedValue({ error: null });
    await signUp({ ...student, academic: undefined, affiliation: 'teacher' });
    const data = auth.signUp.mock.calls[0]![0].options.data;
    expect(data).not.toHaveProperty('academic');
    expect(data.affiliation).toBe('teacher');
  });

  it('não envia academic mesmo que um chamador o passe a um professor', async () => {
    auth.signUp.mockResolvedValue({ error: null });
    await signUp({ ...student, affiliation: 'staff' });
    expect(auth.signUp.mock.calls[0]![0].options.data).not.toHaveProperty('academic');
  });

  it('traduz códigos dos triggers através de translateDbError', async () => {
    auth.signUp.mockResolvedValue({ error: { message: 'INVALID_PHONE', status: 500 } });
    await expect(signUp(student)).rejects.toThrow(
      'Indica um número angolano com 9 algarismos, a começar por 9.',
    );
  });

  it('traduz erros do Auth e esconde texto técnico', async () => {
    auth.signUp.mockResolvedValue({
      error: { message: 'User already registered', code: 'user_already_exists' },
    });
    await expect(signUp(student)).rejects.toThrow(
      'Não foi possível criar a conta. Se já tens conta, entra.',
    );
    auth.signUp.mockResolvedValue({ error: { message: 'Database error saving new user' } });
    await expect(signUp(student)).rejects.toThrow(
      'Não foi possível criar a conta. Revê os dados e tenta outra vez.',
    );
    auth.signUp.mockResolvedValue({ error: { message: 'boom 10.0.0.1' } });
    await expect(signUp(student)).rejects.toThrow('Algo correu mal. Tenta outra vez.');
  });

  it('email já registado com a confirmação ligada (utilizador sem identidades) dá erro', async () => {
    // Com «Confirm email» ligado, o GoTrue não devolve erro para um email que já existe:
    // devolve um utilizador falso com `identities: []` e sem sessão.
    auth.signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [] }, session: null },
      error: null,
    });
    await expect(signUp(student)).rejects.toThrow(
      'Não foi possível criar a conta. Se já tens conta, entra.',
    );
  });

  it('conta nova com a confirmação ligada (com identidade, sem sessão) não dá erro', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [{ id: 'i' }] }, session: null },
      error: null,
    });
    await expect(signUp(student)).resolves.toBe('confirm-email');
  });

  it('erros de rede também dão mensagem genérica', async () => {
    auth.signUp.mockRejectedValue(new TypeError('fetch failed 127.0.0.1'));
    await expect(signUp(student)).rejects.toThrow('Algo correu mal. Tenta outra vez.');
  });
});

describe('resendConfirmation', () => {
  it('pede outra ligação de registo com o redirect para /confirmar', async () => {
    auth.resend.mockResolvedValue({ error: null });
    await resendConfirmation('maria@example.com');
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'maria@example.com',
      options: { emailRedirectTo: `${window.location.origin}/confirmar` },
    });
  });

  it('o limite do GoTrue dá a mensagem do limite', async () => {
    auth.resend.mockResolvedValue({
      error: { code: 'over_email_send_rate_limit', status: 429, message: 'x' },
    });
    await expect(resendConfirmation('a@b.ao')).rejects.toThrow(
      'Pediste muitas ligações. Espera um minuto e tenta outra vez.',
    );
  });

  it('outro erro do GoTrue ou falha de rede dão a mensagem genérica', async () => {
    auth.resend.mockResolvedValue({ error: { status: 500, message: 'boom 10.0.0.1' } });
    await expect(resendConfirmation('a@b.ao')).rejects.toThrow('Algo correu mal. Tenta outra vez.');
    auth.resend.mockRejectedValue(new TypeError('fetch failed'));
    await expect(resendConfirmation('a@b.ao')).rejects.toThrow('Algo correu mal. Tenta outra vez.');
  });
});

describe('hasSession', () => {
  it('verdadeiro só com sessão; erros dão falso', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
    await expect(hasSession()).resolves.toBe(true);
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await expect(hasSession()).resolves.toBe(false);
    auth.getSession.mockRejectedValue(new Error('x'));
    await expect(hasSession()).resolves.toBe(false);
  });
});

describe('signIn', () => {
  it('chama signInWithPassword', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await signIn({ email: 'a@b.co', password: 'x' });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'x' });
  });

  it('palavra-passe errada e email desconhecido dão a mesma mensagem', async () => {
    const err = { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 };
    auth.signInWithPassword.mockResolvedValue({ error: err });
    const wrongPassword = await signIn({ email: 'existe@b.co', password: 'errada' }).catch(
      (e: Error) => e.message,
    );
    const unknownEmail = await signIn({ email: 'nao@b.co', password: 'errada' }).catch(
      (e: Error) => e.message,
    );
    expect(wrongPassword).toBe('Email ou palavra-passe errados.');
    expect(unknownEmail).toBe(wrongPassword);
  });
});

describe('signOut', () => {
  it.each(['local', 'global'] as const)('passa o scope %s', async (scope) => {
    auth.signOut.mockResolvedValue({ error: null });
    await signOut(scope);
    expect(auth.signOut).toHaveBeenCalledWith({ scope });
  });
  it('traduz erros', async () => {
    auth.signOut.mockResolvedValue({ error: { message: 'boom' } });
    await expect(signOut('local')).rejects.toThrow('Algo correu mal. Tenta outra vez.');
  });
});

describe('getMyProfile', () => {
  const row = {
    full_name: 'Maria',
    phone: '912345678',
    affiliation: 'student',
    course: 'Gestão',
    curricular_year: '2.º ano',
    shift: 'Manhã',
    class_group: 'A',
    is_admin: false,
  };

  it('chama get_my_profile e devolve o perfil', async () => {
    rpc.mockResolvedValue({ data: [row], error: null });
    expect(await getMyProfile()).toEqual({
      fullName: 'Maria',
      phone: '912345678',
      affiliation: 'student',
      course: 'Gestão',
      curricularYear: '2.º ano',
      shift: 'Manhã',
      classGroup: 'A',
      isAdmin: false,
    });
    expect(rpc).toHaveBeenCalledWith('get_my_profile');
  });

  it('devolve campos académicos null para professores', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          ...row,
          affiliation: 'teacher',
          course: null,
          curricular_year: null,
          shift: null,
          class_group: null,
        },
      ],
      error: null,
    });
    const p = await getMyProfile();
    expect(p.course).toBeNull();
    expect(p.classGroup).toBeNull();
  });

  it('lança «não encontrado» quando não há linha', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getMyProfile()).rejects.toThrow('Não encontrámos o que procuras.');
  });

  it('traduz erros da base de dados', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'NOT_ALLOWED', code: 'P0001' } });
    await expect(getMyProfile()).rejects.toThrow('Não tens permissão para fazer isto.');
    rpc.mockResolvedValue({ data: null, error: { message: 'relation x does not exist' } });
    await expect(getMyProfile()).rejects.toThrow('Algo correu mal. Tenta outra vez.');
  });
});

describe('recuperação da palavra-passe', () => {
  it('requestPasswordReset pede a ligação com o redirectTo para /recuperar', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    await requestPasswordReset('maria@example.com');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('maria@example.com', {
      redirectTo: `${window.location.origin}/recuperar`,
    });
  });

  it('requestPasswordReset engole «utilizador inexistente» (sem enumeração de contas)', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      error: { code: 'user_not_found', message: 'User not found', status: 400 },
    });
    await expect(requestPasswordReset('ninguem@example.com')).resolves.toBeUndefined();
  });

  it('requestPasswordReset mostra o limite do GoTrue em PT-AO', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      error: { code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    await expect(requestPasswordReset('maria@example.com')).rejects.toThrow(
      'Pediste muitas ligações. Espera um minuto e tenta outra vez.',
    );
  });

  it('requestPasswordReset: falha de rede vira a mensagem genérica', async () => {
    auth.resetPasswordForEmail.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestPasswordReset('maria@example.com')).rejects.toThrow(
      'Algo correu mal. Tenta outra vez.',
    );
  });

  it('startRecoverySession chama setSession com os dois tokens', async () => {
    auth.setSession.mockResolvedValue({ error: null });
    await startRecoverySession('AAA', 'RRR');
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'AAA', refresh_token: 'RRR' });
  });

  it('startRecoverySession falha se o GoTrue recusar os tokens, sem os repetir na mensagem', async () => {
    auth.setSession.mockResolvedValue({ error: { message: 'invalid JWT AAA' } });
    await expect(startRecoverySession('AAA', 'RRR')).rejects.toThrow(
      expect.not.objectContaining({ message: expect.stringContaining('AAA') }),
    );
  });

  function jwt(amr: unknown) {
    const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
    return `${b64({ alg: 'HS256' })}.${b64({ amr })}.sig`;
  }

  it('hasRecoverySession: só amr com otp ou recovery conta', async () => {
    const withAmr = (amr: unknown) =>
      auth.getSession.mockResolvedValue({
        data: { session: { access_token: jwt(amr) } },
        error: null,
      });
    withAmr([{ method: 'otp', timestamp: 1 }]);
    expect(await hasRecoverySession()).toBe(true);
    withAmr([{ method: 'recovery', timestamp: 1 }]);
    expect(await hasRecoverySession()).toBe(true);
    withAmr([{ method: 'password', timestamp: 1 }]);
    expect(await hasRecoverySession()).toBe(false);
    withAmr(undefined);
    expect(await hasRecoverySession()).toBe(false);
    auth.getSession.mockResolvedValue({ data: { session: { access_token: 'lixo' } }, error: null });
    expect(await hasRecoverySession()).toBe(false);
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await hasRecoverySession()).toBe(false);
  });

  it('requestPasswordReset: qualquer 429 é o limite, mesmo sem código', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'x', status: 429 } });
    await expect(requestPasswordReset('maria@example.com')).rejects.toThrow(
      'Pediste muitas ligações. Espera um minuto e tenta outra vez.',
    );
  });

  it('requestPasswordReset: 5xx dá a mensagem genérica', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'boom', status: 503 } });
    await expect(requestPasswordReset('maria@example.com')).rejects.toThrow(
      'Algo correu mal. Tenta outra vez.',
    );
  });

  it('updatePassword chama updateUser e traduz weak_password', async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    await updatePassword('nova-palavra-1');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'nova-palavra-1' });
    auth.updateUser.mockResolvedValue({ error: { code: 'weak_password', message: 'x' } });
    await expect(updatePassword('abc')).rejects.toThrow('Pelo menos 8 caracteres.');
  });

  it('updatePassword traduz same_password', async () => {
    auth.updateUser.mockResolvedValue({ error: { code: 'same_password', message: 'x' } });
    await expect(updatePassword('igual-123')).rejects.toThrow(
      'Escolhe uma palavra-passe diferente da atual.',
    );
  });

  it.each(['current_password_required', 'reauthentication_needed'])(
    'updatePassword: %s marca a ligação como expirada',
    async (code) => {
      auth.updateUser.mockResolvedValue({ error: { code, message: 'x' } });
      await expect(updatePassword('nova-palavra-1')).rejects.toMatchObject({
        message: 'Esta ligação já não serve. Pede uma nova para mudar a palavra-passe.',
        code: LINK_EXPIRED,
      });
    },
  );
});
