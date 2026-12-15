/* global AbortSignal, console, fetch, setTimeout */
const transientStatuses = new Set([408, 429, 500, 502, 503, 504]);
const transientCodes = new Set([
  'EAI_AGAIN',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function retryAfterMs(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

// Only registry GETs are retryable. Never turn a failed read into a missing
// version: the caller uses absence to decide whether to publish.
export async function registryMetadata(path, { install = false, deadline = Infinity } = {}) {
  const end = Math.min(deadline, Date.now() + 90_000);
  const headers = { Accept: install ? 'application/vnd.npm.install-v1+json' : 'application/json' };
  for (let attempt = 1; ; attempt++) {
    const remaining = end - Date.now();
    if (remaining <= 0) throw new Error(`Registry metadata deadline exceeded: ${path}`);
    const signal = AbortSignal.timeout(Math.min(30_000, remaining));
    let failure;
    let delay = 1000 * 2 ** (attempt - 1);
    try {
      const response = await fetch(`https://registry.npmjs.org/${path}`, { headers, signal });
      if (response.ok) {
        const data = await response.json();
        if (!data || typeof data !== 'object' || Array.isArray(data))
          throw new Error(`Invalid registry metadata: ${path}`);
        return data;
      }
      await response.body?.cancel().catch(() => {});
      if (response.status === 404) return null;
      failure = new Error(`Registry metadata failed: ${response.status} ${path}`);
      if (!transientStatuses.has(response.status)) throw failure;
      delay = Math.max(delay, retryAfterMs(response.headers.get('retry-after')));
    } catch (error) {
      const code = error.name === 'TimeoutError' ? error.name : (error.cause?.code ?? error.code);
      if (code !== 'TimeoutError' && !transientCodes.has(code)) throw error;
      failure = new Error(`Registry metadata failed: ${code} ${path}`, { cause: error });
    }
    if (attempt >= 4 || Date.now() + delay >= end) throw failure;
    console.warn(`${failure.message}. Retrying GET in ${delay}ms (attempt ${attempt + 1}/4)`);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
