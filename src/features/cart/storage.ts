// O que o carrinho guarda no sessionStorage: o produto que o visitante quis juntar antes de
// entrar (C06) e o `request_id` do checkout (C08). O sessionStorage pode faltar (modo privado,
// bloqueado): cada acesso está protegido e, sem ele, o checkout guarda o id só na memória.

const PENDING_KEY = 'paia:pending-cart';
const REQUEST_KEY = 'paia:checkout-request';
/** O pedido de juntar caduca: quem desistiu de entrar não encontra o produto mais tarde. */
const PENDING_TTL_MS = 30 * 60_000;
/**
 * Um `request_id` guardado também caduca: um carrinho igual montado muito depois é outra compra,
 * e reutilizar o id devolveria o grupo antigo sem criar pedidos.
 */
const REQUEST_TTL_MS = 30 * 60_000;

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

/** O `request_id` guardado para este carrinho (`signature`) há menos de 30 min, ou `null`. */
export function loadRequestId(signature: string, now = Date.now()): string | null {
  const value = read(REQUEST_KEY);
  if (!value || typeof value !== 'object') return null;
  const { key, id, at } = value as Record<string, unknown>;
  if (typeof at !== 'number' || now - at > REQUEST_TTL_MS || now < at) return null;
  return key === signature && typeof id === 'string' && UUID_RE.test(id) ? id : null;
}

/** Guarda o id com a hora em que nasceu (não muda nas novas tentativas com o mesmo id). */
export function saveRequestId(signature: string, id: string, now = Date.now()): void {
  write(REQUEST_KEY, { key: signature, id, at: now });
}

export function clearRequestId(): void {
  write(REQUEST_KEY, null);
}
