/**
 * Cliente HTTP compartilhado para as fontes públicas.
 *
 * - Cache persistente do Next (fetch com `next.revalidate`), então cada URL
 *   só bate na fonte de novo depois do tempo de revalidação.
 * - Fila por host: o PNCP devolve 429 com poucas chamadas em paralelo, então
 *   chamadas ao mesmo host saem uma de cada vez, com intervalo mínimo.
 * - Retry com espera em 429/5xx/timeout.
 */

export class UpstreamError extends Error {
  constructor(
    public readonly source: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

type GetOptions = {
  /** segundos no cache do Next; 0 desliga */
  revalidate?: number;
  timeoutMs?: number;
  retries?: number;
  /** nome amigável da fonte, para mensagens de erro */
  source?: string;
  headers?: Record<string, string>;
};

const MIN_GAP_MS: Record<string, number> = {
  "pncp.gov.br": 400,
  // OpenStreetMap pede no máximo 1 consulta por segundo
  "nominatim.openstreetmap.org": 1100,
  "brasilapi.com.br": 250,
};

const chains = new Map<string, Promise<unknown>>();
const lastStart = new Map<string, number>();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Enfileira `task` atrás das outras chamadas ao mesmo host. */
function enqueue<T>(host: string, task: () => Promise<T>): Promise<T> {
  const gap = MIN_GAP_MS[host] ?? 0;
  if (!gap) return task(); // hosts sem limite conhecido (TCE-RJ) rodam em paralelo
  const prev = chains.get(host) ?? Promise.resolve();
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      const wait = (lastStart.get(host) ?? 0) + gap - Date.now();
      if (wait > 0) await sleep(wait);
      lastStart.set(host, Date.now());
      return task();
    });
  chains.set(host, run);
  return run;
}

/**
 * GET que devolve JSON. Devolve `null` para 204 (o PNCP usa 204 para
 * "nenhum resultado").
 */
export async function getJson<T>(url: string, opts: GetOptions = {}): Promise<T | null> {
  const { revalidate = 6 * 3600, timeoutMs = 30_000, retries = 3, source = new URL(url).host, headers = {} } = opts;
  const host = new URL(url).host;

  let attempt = 0;
  while (true) {
    attempt++;
    const res = await enqueue(host, async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        return await fetch(url, {
          headers: { accept: "application/json", "user-agent": "raio-x-licitacoes (projeto civico; github.com/G4rutti/raio-x-licitacoes)", ...headers },
          signal: ctrl.signal,
          ...(revalidate > 0 ? { next: { revalidate } } : { cache: "no-store" as const }),
        });
      } catch (err) {
        return err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timer);
      }
    });

    if (res instanceof Error) {
      if (attempt <= retries) {
        await sleep(1000 * 2 ** (attempt - 1));
        continue;
      }
      throw new UpstreamError(source, 0, `${source} não respondeu (${res.message})`);
    }
    if (res.status === 204) return null;
    if (res.ok) return (await res.json()) as T;

    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt <= retries) {
      const ra = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * 2 ** (attempt - 1));
      continue;
    }
    throw new UpstreamError(source, res.status, `${source} respondeu ${res.status}`);
  }
}

/** Primeira lista encontrada nos valores de um objeto (o TCE-RJ embrulha as listas). */
export function firstArray<T>(obj: unknown): T[] {
  if (Array.isArray(obj)) return obj as T[];
  if (obj && typeof obj === "object") {
    for (const v of Object.values(obj)) if (Array.isArray(v)) return v as T[];
  }
  return [];
}
