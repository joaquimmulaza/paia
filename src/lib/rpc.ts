// Chamadas à base pelo supabase-js: qualquer falha vira `RpcError`, com o texto PT-AO em
// `message` (nunca texto técnico), o código estável em `code` e o `detail` do P0001 (o id do
// produto em causa, por exemplo). Os ecrãs decidem pelo código, não pelo texto.
import { MESSAGES, translateDbError, type ErrorContext } from './errors';

/** O erro como o supabase-js o devolve (PostgREST): o `detail` do Postgres vem em `details`. */
export interface DbFailure {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

export interface Reply {
  data: unknown;
  count?: number | null;
  error: DbFailure | null;
}

/** Sem resposta da base (rede, servidor em baixo): o pedido pode ou não ter chegado. */
export const NETWORK = 'NETWORK';
/** Um erro sem código de negócio (por exemplo, um 23505 cru): mostra-se o texto genérico. */
export const UNKNOWN = 'UNKNOWN';

const CODE_RE = /^[A-Z][A-Z0-9_]*$/;

export class RpcError extends Error {
  readonly code: string;
  readonly detail: string | null;

  constructor(message: string, code: string, detail: string | null = null) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
    this.detail = detail;
  }
}

/**
 * O código de negócio e o `detail`. Os erros de negócio são P0001 com a mensagem igual ao código;
 * 22P02 (sintaxe inválida, por exemplo um uuid mal formado) é «não encontrado»; o resto é UNKNOWN
 * (o texto técnico nunca passa como código).
 */
export function rpcErrorCode(error: DbFailure): { code: string; detail: string | null } {
  if (error.code === '22P02') return { code: 'NOT_FOUND', detail: null };
  if (CODE_RE.test(error.message)) return { code: error.message, detail: error.details ?? null };
  return { code: UNKNOWN, detail: null };
}

/** Executa o pedido; erro da base ou da rede vira `RpcError`. Devolve a resposta. */
export async function send(
  request: () => PromiseLike<Reply>,
  context?: ErrorContext,
): Promise<Reply> {
  let result: Reply;
  try {
    result = await request();
  } catch {
    throw new RpcError(MESSAGES.generic, NETWORK);
  }
  if (result.error) {
    const { code, detail } = rpcErrorCode(result.error);
    throw new RpcError(translateDbError(code, context), code, detail);
  }
  return result;
}

/** Como `send`, mas devolve só `data`. */
export async function exec(
  request: () => PromiseLike<Reply>,
  context?: ErrorContext,
): Promise<unknown> {
  return (await send(request, context)).data;
}

export function rows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

/** A hora tem de levar o fuso (`Z` ou `±hh:mm`): sem ele, o servidor lê-a noutro fuso. */
const OFFSET_RE = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/i;

/**
 * Normaliza uma hora para `toISOString()` (UTC, com `Z`). `null` passa («O mais cedo possível»).
 * Uma hora sem fuso ou inválida não chega a ser enviada: dá `INVALID_TIME`.
 */
export function toIsoInstant(value: string | null): string | null {
  if (value === null) return null;
  const date = new Date(value);
  if (!OFFSET_RE.test(value.trim()) || Number.isNaN(date.getTime())) {
    throw new RpcError(MESSAGES.invalidTime, 'INVALID_TIME');
  }
  return date.toISOString();
}
