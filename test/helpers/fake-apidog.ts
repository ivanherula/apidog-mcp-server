import type { Config } from '../../src/types.js';

// Every ID, host and token in the tests is made up. Never copy real project data in here.
export const testConfig: Config = {
  accessToken: 'test-token',
  projectId: '1001',
  baseUrl: 'https://api.example.test/api/v1',
  apiVersion: '2024-03-28',
  timeoutMs: 1_000,
};

export interface RecordedCall {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

type Handler = (call: RecordedCall, signal?: AbortSignal) => Response | Promise<Response> | undefined;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** A stand-in for Apidog: records every request and answers with `handler`, or `{success: true, data: null}`. */
export function fakeApidog() {
  const calls: RecordedCall[] = [];
  let handler: Handler = () => undefined;

  const fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    let body: unknown = init.body;
    if (typeof init.body === 'string' && headers['content-type'] === 'application/json') {
      body = JSON.parse(init.body);
    }
    const call: RecordedCall = { method: init.method ?? 'GET', url: new URL(String(input)), headers, body };
    calls.push(call);
    const response = await handler(call, init.signal ?? undefined);
    return response ?? json({ success: true, data: null });
  };

  return {
    fetch: fetch as typeof globalThis.fetch,
    calls,
    on(next: Handler) {
      handler = next;
    },
    last(): RecordedCall {
      const call = calls.at(-1);
      if (!call) throw new Error('no request was made');
      return call;
    },
  };
}
