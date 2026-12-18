import { describe, expect, it } from 'vitest';
import { ApidogApiError, ApidogClient } from '../src/client.js';
import { fakeApidog, json, testConfig } from './helpers/fake-apidog.js';

function setup(config = testConfig) {
  const apidog = fakeApidog();
  const client = new ApidogClient(config, { fetch: apidog.fetch });
  return { apidog, client };
}

describe('ApidogClient requests', () => {
  it('sends the token, the project and the locale', async () => {
    const { apidog, client } = setup();
    await client.get('/projects/1001/test-cases', { fields: 'id,name' });

    const call = apidog.last();
    expect(call.method).toBe('GET');
    expect(call.url.origin + call.url.pathname).toBe('https://api.example.test/api/v1/projects/1001/test-cases');
    expect(call.url.searchParams.get('locale')).toBe('en-US');
    expect(call.url.searchParams.get('fields')).toBe('id,name');
    expect(call.headers['authorization']).toBe('Bearer test-token');
    expect(call.headers['x-project-id']).toBe('1001');
  });

  it('sends the branch only when one is configured', async () => {
    const plain = setup();
    await plain.client.get('/x');
    expect(plain.apidog.last().headers['x-branch-id']).toBeUndefined();

    const branched = setup({ ...testConfig, branchId: '3001' });
    await branched.client.get('/x');
    expect(branched.apidog.last().headers['x-branch-id']).toBe('3001');
  });

  it('sends JSON bodies', async () => {
    const { apidog, client } = setup();
    await client.post('/things', { name: 'a' });
    expect(apidog.last().headers['content-type']).toBe('application/json');
    expect(apidog.last().body).toEqual({ name: 'a' });
  });

  it('sends form bodies', async () => {
    const { apidog, client } = setup();
    await client.postForm('/folders', { name: 'Smoke tests', parentId: '0' });
    expect(apidog.last().headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(apidog.last().body).toBe('name=Smoke+tests&parentId=0');
  });

  it('adds the API version header to public API calls only', async () => {
    const { apidog, client } = setup();
    await client.get('/x');
    expect(apidog.last().headers['x-apidog-api-version']).toBeUndefined();

    await client.publicRequest('POST', '/projects/1001/import-openapi', {});
    expect(apidog.last().headers['x-apidog-api-version']).toBe('2024-03-28');
  });
});

describe('ApidogClient public API address', () => {
  // Apidog's web-app address (/api/v1) accepts the export call but ignores oasVersion and exportFormat.
  it('sends public API calls to the documented /v1 address', async () => {
    const { apidog, client } = setup();
    await client.publicRequest('POST', '/projects/1001/export-openapi', {});
    const call = apidog.last();
    expect(call.url.origin + call.url.pathname).toBe('https://api.example.test/v1/projects/1001/export-openapi');
  });

  it('uses the same rule for the EU region', async () => {
    const { apidog, client } = setup({ ...testConfig, baseUrl: 'https://api.eu.example.test/api/v1' });
    await client.publicRequest('POST', '/projects/1001/import-openapi', {});
    expect(apidog.last().url.origin + apidog.last().url.pathname).toBe('https://api.eu.example.test/v1/projects/1001/import-openapi');
  });

  it('sends only the documented headers to the public API', async () => {
    const { apidog, client } = setup({ ...testConfig, branchId: '3001' });
    await client.publicRequest('POST', '/projects/1001/import-openapi', {});
    expect(Object.keys(apidog.last().headers).sort()).toEqual(['authorization', 'content-type', 'x-apidog-api-version']);
  });
});

describe('ApidogClient responses', () => {
  it('returns the data of a successful response', async () => {
    const { apidog, client } = setup();
    apidog.on(() => json({ success: true, data: [{ id: 1 }] }));
    await expect(client.get('/x')).resolves.toEqual([{ id: 1 }]);
  });

  it('returns undefined for 204 No Content', async () => {
    const { apidog, client } = setup();
    apidog.on(() => new Response(null, { status: 204 }));
    await expect(client.delete('/x')).resolves.toBeUndefined();
  });

  it('throws with the HTTP status and Apidog error message', async () => {
    const { apidog, client } = setup();
    apidog.on(() => json({ success: false, errorCode: 'TEST_403', errorMessage: 'No project maintainer privilege' }, 403));

    const error = await client.get('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApidogApiError);
    expect((error as ApidogApiError).status).toBe(403);
    expect((error as Error).message).toContain('HTTP 403');
    expect((error as Error).message).toContain('No project maintainer privilege');
  });

  it('throws when Apidog answers 200 with success: false', async () => {
    const { apidog, client } = setup();
    apidog.on(() => json({ success: false, errorMessage: 'Name is required' }));
    await expect(client.post('/x', {})).rejects.toThrow('Name is required');
  });

  it('shortens very long error bodies', async () => {
    const { apidog, client } = setup();
    apidog.on(() => new Response('x'.repeat(10_000), { status: 502 }));
    const error = (await client.get('/x').catch((e: unknown) => e)) as Error;
    expect(error.message.length).toBeLessThan(2_200);
  });

  it('never puts the token in an error message', async () => {
    const { apidog, client } = setup();
    apidog.on(() => json({ success: false }, 500));
    const error = (await client.get('/x').catch((e: unknown) => e)) as Error;
    expect(error.message).not.toContain('test-token');
  });

  it('retries a read once after a network error', async () => {
    const { apidog, client } = setup();
    let attempts = 0;
    apidog.on(() => {
      attempts++;
      if (attempts === 1) throw new TypeError('fetch failed', { cause: new Error('Connect Timeout Error') });
      return json({ success: true, data: ['ok'] });
    });
    await expect(client.get('/x')).resolves.toEqual(['ok']);
    expect(attempts).toBe(2);
  });

  it('never retries a change, because the first attempt may have reached Apidog', async () => {
    const { apidog, client } = setup();
    apidog.on(() => {
      throw new TypeError('fetch failed', { cause: new Error('socket hang up') });
    });
    await expect(client.post('/x', {})).rejects.toThrow('socket hang up');
    expect(apidog.calls).toHaveLength(1);
  });

  it('says when Apidog cannot be reached, and why', async () => {
    const { apidog, client } = setup();
    apidog.on(() => {
      throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED 127.0.0.1:9') });
    });
    await expect(client.get('/x')).rejects.toThrow(
      'Could not reach Apidog at https://api.example.test: connect ECONNREFUSED 127.0.0.1:9'
    );
  });

  it('gives up when Apidog does not answer in time', async () => {
    const { apidog, client } = setup({ ...testConfig, timeoutMs: 20 });
    apidog.on(
      (_call, signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason));
        })
    );
    await expect(client.get('/slow')).rejects.toThrow('did not answer within');
  });
});

describe('ApidogClient timeouts on changes', () => {
  it('warns that a change that timed out may still be applied', async () => {
    const apidog = fakeApidog();
    const client = new ApidogClient({ ...testConfig, timeoutMs: 20 }, { fetch: apidog.fetch });
    apidog.on(
      (_call, signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason));
        })
    );
    const error = (await client.publicRequest('POST', '/projects/1001/import-openapi', {}).catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('did not answer within');
    expect(error.message).toContain('may still have been applied');
    expect(error.message).toContain('APIDOG_TIMEOUT_MS');
  });
});

describe('ApidogClient public API responses', () => {
  it('unwraps an import result that has data but no success field', async () => {
    const { apidog, client } = setup();
    const result = { counters: { endpointCreated: 1 }, errors: [] };
    apidog.on(() => json({ data: result }));
    await expect(client.publicRequest('POST', '/projects/1001/import-openapi', {})).resolves.toEqual(result);
  });

  it('returns an exported OpenAPI document as it is', async () => {
    const { apidog, client } = setup();
    const spec = { openapi: '3.1.0', info: { title: 'Example', version: '1.0.0' }, paths: {} };
    apidog.on(() => json(spec));
    await expect(client.publicRequest('POST', '/projects/1001/export-openapi', {})).resolves.toEqual(spec);
  });

  it('returns a YAML export as text', async () => {
    const { apidog, client } = setup();
    apidog.on(() => new Response('openapi: 3.1.0\ninfo:\n  title: Example\n', { status: 200 }));
    await expect(client.publicRequest('POST', '/projects/1001/export-openapi', {})).resolves.toBe(
      'openapi: 3.1.0\ninfo:\n  title: Example\n'
    );
  });
});
