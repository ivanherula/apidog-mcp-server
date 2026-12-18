import type { Config } from './types.js';

const MAX_ERROR_LENGTH = 2_000;

export class ApidogApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApidogApiError';
  }
}

export interface ClientDeps {
  /** Replaces the global fetch, e.g. with a fake Apidog in tests. */
  fetch?: typeof fetch;
}

interface RequestOptions {
  body?: unknown;
  form?: Record<string, string>;
  params?: Record<string, string>;
  /** Apidog's documented public API: it needs the X-Apidog-Api-Version header and answers in its own shapes. */
  publicApi?: boolean;
}

export class ApidogClient {
  private readonly config: Config;
  private readonly fetch: typeof fetch;

  constructor(config: Config, deps: ClientDeps = {}) {
    this.config = config;
    this.fetch = deps.fetch ?? globalThis.fetch;
  }

  get project(): string {
    return this.config.projectId;
  }

  /** The branch from APIDOG_BRANCH_ID, as a number, for public API bodies that take a branch ID. */
  get branch(): number | undefined {
    const id = Number(this.config.branchId);
    return this.config.branchId && Number.isFinite(id) ? id : undefined;
  }

  get<T>(path: string, params?: Record<string, string>): Promise<T> {
    return this.request<T>('GET', path, { params });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, { body });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', path, { body });
  }

  delete<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('DELETE', path, { body });
  }

  postForm<T>(path: string, form: Record<string, string>): Promise<T> {
    return this.request<T>('POST', path, { form });
  }

  publicRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.request<T>(method, path, { body, publicApi: true });
  }

  private headers(options: RequestOptions): Record<string, string> {
    if (options.publicApi) {
      // Only what the public API documents; the branch goes in the request body there.
      return {
        Authorization: `Bearer ${this.config.accessToken}`,
        'Content-Type': 'application/json',
        'X-Apidog-Api-Version': this.config.apiVersion,
      };
    }
    return {
      Authorization: `Bearer ${this.config.accessToken}`,
      'x-project-id': this.config.projectId,
      ...(this.config.branchId ? { 'x-branch-id': this.config.branchId } : {}),
      'x-client-mode': 'web',
      'x-client-version': '2.8.9',
      'x-device-id': '@ivanherula/apidog-mcp-server',
      'Content-Type': options.form ? 'application/x-www-form-urlencoded' : 'application/json',
      Accept: 'application/json',
    };
  }

  /**
   * The web app's API lives under /api/v1 and the documented public API under /v1, on the same host. The web-app
   * address also answers public calls, but ignores some of their options (such as oasVersion on export).
   */
  private get publicBaseUrl(): string {
    return this.config.baseUrl.replace(/\/api\/v1\/?$/, '/v1');
  }

  private url(path: string, options: RequestOptions): string {
    const base = options.publicApi ? this.publicBaseUrl : this.config.baseUrl;
    const url = new URL(`${base}${path}`);
    url.searchParams.set('locale', 'en-US');
    for (const [key, value] of Object.entries(options.params ?? {})) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  }

  private async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    let body: string | undefined;
    if (options.form) body = new URLSearchParams(options.form).toString();
    else if (options.body !== undefined) body = JSON.stringify(options.body);

    const response = await this.send(method, path, options, body);

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    const parsed = parseJson(text);

    if (!response.ok) {
      throw new ApidogApiError(response.status, `HTTP ${response.status}: ${describeError(parsed, text)}`);
    }

    if (parsed === undefined) {
      // Only the public export answers with something other than JSON (a YAML document).
      if (options.publicApi) return text as T;
      throw new ApidogApiError(response.status, `Apidog sent a response that is not JSON: ${shorten(text)}`);
    }

    if (isRecord(parsed) && parsed['success'] === false) {
      throw new ApidogApiError(response.status, describeError(parsed, text));
    }

    // The web API wraps results as {success, data}, the public import as {data}; the public export is the bare document.
    if (isRecord(parsed) && 'data' in parsed) {
      return parsed['data'] as T;
    }
    return parsed as T;
  }

  /** Sends the request. A read that fails on the network is tried once more; a change never is. */
  private async send(method: string, path: string, options: RequestOptions, body: string | undefined): Promise<Response> {
    const attempts = method === 'GET' ? 2 : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.fetch(this.url(path, options), {
          method,
          headers: this.headers(options),
          body,
          signal: AbortSignal.timeout(this.config.timeoutMs),
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'TimeoutError') {
          const seconds = this.config.timeoutMs / 1000;
          const warning =
            method === 'GET'
              ? ''
              : ' The change may still have been applied: check in Apidog before you retry,' +
                ' and raise APIDOG_TIMEOUT_MS for large imports.';
          throw new Error(`Apidog did not answer within ${seconds}s: ${method} ${path}.${warning}`);
        }
        if (attempt < attempts) continue;
        // fetch reports network failures as "fetch failed"; the cause says what actually went wrong.
        const cause = err instanceof Error && err.cause instanceof Error ? err.cause.message : String(err);
        throw new Error(`Could not reach Apidog at ${new URL(this.config.baseUrl).origin}: ${cause}`);
      }
    }
  }
}

function parseJson(text: string): unknown {
  if (text.trim() === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describeError(parsed: unknown, text: string): string {
  if (isRecord(parsed) && typeof parsed['errorMessage'] === 'string') {
    const code = parsed['errorCode'] ? ` (${String(parsed['errorCode'])})` : '';
    return `${parsed['errorMessage']}${code}`;
  }
  return shorten(text);
}

function shorten(text: string): string {
  return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}… (${text.length} characters)` : text;
}
