import { MESSAGES, isKnownDbCode, translateAuthError, translateDbError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Affiliation, SignInInput, SignUpInput } from './schemas';

/** Perfil do próprio utilizador (`get_my_profile()`). Para professores e funcionários os dados académicos são null. */
export interface MyProfile {
  fullName: string;
  phone: string;
  affiliation: Affiliation;
  course: string | null;
  curricularYear: string | null;
  shift: string | null;
  classGroup: string | null;
  isAdmin: boolean;
}

interface AuthLikeError {
  message?: string;
  code?: string;
  status?: number;
}

/** O GoTrue pode devolver a mensagem do trigger tal e qual; se for um código conhecido, traduz-se como erro da base de dados. */
function translateSignUpError(err: AuthLikeError): string {
  return isKnownDbCode(err.message) ? translateDbError(err.message) : translateAuthError(err);
}

/** Corre uma chamada ao Auth; qualquer falha (incluindo rede) vira `Error(mensagem PT-AO)`. Nada técnico sai daqui. */
async function run(
  call: () => PromiseLike<{ error: AuthLikeError | null }>,
  translate: (err: AuthLikeError) => string = translateAuthError,
): Promise<void> {
  let error: AuthLikeError | null;
  try {
    ({ error } = await call());
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (error) throw new Error(translate(error));
}

/** A ligação do email de confirmação abre `/confirmar` (tem de estar nas Redirect URLs do Supabase). */
function confirmRedirect(): string {
  return `${window.location.origin}/confirmar`;
}

/**
 * Cria a conta. `'confirm-email'` quando o GoTrue não abriu sessão (confirmação de email ligada):
 * o ecrã mostra o K02b em vez de seguir como se a pessoa já tivesse entrado.
 */
export async function signUp(input: SignUpInput): Promise<'signed-in' | 'confirm-email'> {
  const data: Record<string, unknown> = {
    full_name: input.fullName,
    phone: input.phone,
    affiliation: input.affiliation,
    terms_accepted: true,
  };
  if (input.affiliation === 'student' && input.academic) {
    data.academic = {
      course: input.academic.course,
      curricular_year: input.academic.curricularYear,
      shift: input.academic.shift,
      class_group: input.academic.classGroup,
    };
  }
  let result: Awaited<ReturnType<typeof supabase.auth.signUp>>;
  try {
    result = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data, emailRedirectTo: confirmRedirect() },
    });
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (result.error) throw new Error(translateSignUpError(result.error));
  // Com a confirmação de email ligada (remoto), o GoTrue não dá erro para um email já registado:
  // devolve um utilizador falso, sem identidades. Sem isto, o registo parecia ter corrido bem.
  if (result.data?.user?.identities?.length === 0) throw new Error(MESSAGES.signUpFailed);
  return result.data?.session ? 'signed-in' : 'confirm-email';
}

/** Reenvia a ligação de confirmação (K02b e K01d). Só o limite do GoTrue tem mensagem própria. */
export async function resendConfirmation(email: string): Promise<void> {
  let error: AuthLikeError | null;
  try {
    ({ error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: confirmRedirect() },
    }));
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (!error) return;
  throw new Error(isRateLimited(error) ? MESSAGES.resetRateLimited : MESSAGES.generic);
}

export async function signIn(input: SignInInput): Promise<void> {
  await run(() =>
    supabase.auth.signInWithPassword({ email: input.email, password: input.password }),
  );
}

export async function signOut(scope: 'local' | 'global'): Promise<void> {
  await run(() => supabase.auth.signOut({ scope }));
}

const RESET_RATE_LIMIT_CODES = new Set(['over_email_send_rate_limit', 'over_request_rate_limit']);

function isRateLimited(error: AuthLikeError): boolean {
  return (
    (error.code !== undefined && RESET_RATE_LIMIT_CODES.has(error.code)) ||
    error.message === 'email rate limit exceeded' ||
    error.status === 429
  );
}

/**
 * Pede o email de recuperação. Resolve sempre da mesma maneira, exista ou não a conta (sem enumeração):
 * só o limite do GoTrue e as falhas de rede/servidor viram erro.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  let error: AuthLikeError | null;
  try {
    ({ error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/recuperar`,
    }));
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (!error) return;
  if (isRateLimited(error)) throw new Error(MESSAGES.resetRateLimited);
  if (!error.status || error.status >= 500) throw new Error(MESSAGES.generic);
}

/** Abre a sessão de recuperação com os tokens do fragmento da ligação. Nunca repete os tokens num erro. */
export async function startRecoverySession(accessToken: string, refreshToken: string) {
  await run(() =>
    supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }),
  );
}

/** Lê o `amr` (métodos de autenticação) do access token. Só serve para decidir o que mostrar: o GoTrue é que autoriza. */
function authMethods(accessToken: string): string[] {
  try {
    const payload = accessToken.split('.')[1] ?? '';
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const amr: unknown = (JSON.parse(json) as { amr?: unknown }).amr;
    if (!Array.isArray(amr)) return [];
    return amr
      .map((m) => (typeof m === 'string' ? m : (m as { method?: unknown })?.method))
      .filter((m): m is string => typeof m === 'string');
  } catch {
    return [];
  }
}

/** Verdadeiro se já há sessão neste browser. Erros contam como «sem sessão». */
export async function hasSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session);
  } catch {
    return false;
  }
}

/** Verdadeiro só se a sessão atual nasceu de uma ligação de recuperação (`amr` com `recovery` ou `otp`). */
export async function hasRecoverySession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;
    const methods = authMethods(data.session.access_token);
    return methods.includes('recovery') || methods.includes('otp');
  } catch {
    return false;
  }
}

/** `code` do erro quando a ligação de recuperação já não permite mudar a palavra-passe. */
export const LINK_EXPIRED = 'link_expired';

export async function updatePassword(password: string): Promise<void> {
  let error: AuthLikeError | null;
  try {
    ({ error } = await supabase.auth.updateUser({ password }));
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (!error) return;
  const message = translateAuthError(error);
  if (error.code === 'current_password_required' || error.code === 'reauthentication_needed') {
    throw Object.assign(new Error(message), { code: LINK_EXPIRED });
  }
  throw new Error(message);
}

/** Lança `Error` (não encontrado) se a função não devolver linha; nunca devolve null. */
export async function getMyProfile(): Promise<MyProfile> {
  let result;
  try {
    result = await supabase.rpc('get_my_profile');
  } catch {
    throw new Error(MESSAGES.generic);
  }
  if (result.error) throw new Error(translateDbError(result.error.message));
  const row = result.data?.[0];
  if (!row) throw new Error(MESSAGES.notFound);
  const academic = row as unknown as {
    course: string | null;
    curricular_year: string | null;
    shift: string | null;
    class_group: string | null;
  };
  return {
    fullName: row.full_name,
    phone: row.phone,
    affiliation: row.affiliation,
    course: academic.course,
    curricularYear: academic.curricular_year,
    shift: academic.shift,
    classGroup: academic.class_group,
    isAdmin: row.is_admin,
  };
}
