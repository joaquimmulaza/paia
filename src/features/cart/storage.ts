// O que o carrinho guarda no sessionStorage: o produto que o visitante quis juntar antes de
// entrar (C06) e o `request_id` do checkout (C08). O sessionStorage pode faltar (modo privado,
// bloqueado): cada acesso está protegido e, sem ele, o checkout guarda o id só na memória.

const PENDING_KEY = 'paia:pending-cart';
const REQUEST_KEY = 'paia:checkout-request';
/** O pedido de juntar caduca: quem desistiu de entrar não encontra o produto mais tarde. */
const PENDING_TTL_MS = 30 * 60_000;

function read(key: string): unknown {
  try {
    const raw = sessionStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sem armazenamento: segue sem guardar.
  }
}

export interface PendingAdd {
  productId: string;
  quantity: number;
}

export function savePendingAdd(add: PendingAdd, now = Date.now()): void {
  write(PENDING_KEY, { ...add, at: now });
}

/** Lê e apaga o produto por juntar (uma só vez), se ainda não caducou. */
export function takePendingAdd(now = Date.now()): PendingAdd | null {
  const value = read(PENDING_KEY);
  write(PENDING_KEY, null);
  if (!value || typeof value !== 'object') return null;
  const { productId, quantity, at } = value as Record<string, unknown>;
  if (typeof productId !== 'string' || typeof at !== 'number' || now - at > PENDING_TTL_MS) {
    return null;
  }
  const q = typeof quantity === 'number' && Number.isInteger(quantity) ? quantity : 1;
  return { productId, quantity: Math.min(99, Math.max(1, q)) };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O `request_id` guardado para este carrinho (`signature`), ou `null`. */
export function loadRequestId(signature: string): string | null {
  const value = read(REQUEST_KEY);
  if (!value || typeof value !== 'object') return null;
  const { key, id } = value as Record<string, unknown>;
  return key === signature && typeof id === 'string' && UUID_RE.test(id) ? id : null;
}

export function saveRequestId(signature: string, id: string): void {
  write(REQUEST_KEY, { key: signature, id });
}

export function clearRequestId(): void {
  write(REQUEST_KEY, null);
}
