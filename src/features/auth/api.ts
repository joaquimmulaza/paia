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

export async function signUp(input: SignUpInput): Promise<void> {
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
  await run(
    () => supabase.auth.signUp({ email: input.email, password: input.password, options: { data } }),
    translateSignUpError,
  );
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
  const limited =
    (error.code !== undefined && RESET_RATE_LIMIT_CODES.has(error.code)) ||
    error.message === 'email rate limit exceeded';
  if (limited) throw new Error(translateAuthError(error));
  if (!error.status || error.status >= 500) throw new Error(MESSAGES.generic);
}

/** Abre a sessão de recuperação com os tokens do fragmento da ligação. Nunca repete os tokens num erro. */
export async function startRecoverySession(accessToken: string, refreshToken: string) {
  await run(() =>
    supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }),
  );
}

export async function hasSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session !== null;
  } catch {
    return false;
  }
}

export async function updatePassword(password: string): Promise<void> {
  await run(() => supabase.auth.updateUser({ password }));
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
