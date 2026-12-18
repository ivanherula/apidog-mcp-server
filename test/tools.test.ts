import { describe, expect, it } from 'vitest';
import { connect } from './helpers/connect.js';
import { json, testConfig } from './helpers/fake-apidog.js';

const counters = { endpointCreated: 1, endpointUpdated: 0, endpointFailed: 0, endpointIgnored: 0 };

describe('spec tools', () => {
  const tree = [
    {
      name: 'Users',
      children: [
        { name: 'List users', moduleId: 11 },
        { name: 'Create user', moduleId: 12 },
      ],
    },
    { name: 'Health check', moduleId: 11 },
  ];

  it('list_endpoints keeps only the given module, with its folders', async () => {
    const { apidog, call } = await connect();
    apidog.on(() => json({ success: true, data: tree }));
    expect(await call('list_endpoints', { moduleId: 12 })).toEqual([
      { name: 'Users', children: [{ name: 'Create user', moduleId: 12 }] },
    ]);
  });

  it('list_endpoints finds endpoints by part of their name, ignoring case', async () => {
    const { apidog, call } = await connect();
    apidog.on(() => json({ success: true, data: tree }));
    expect(await call('list_endpoints', { search: 'HEALTH' })).toEqual([{ name: 'Health check', moduleId: 11 }]);
  });

  it('list_endpoints search also matches the endpoint path', async () => {
    const { apidog, call } = await connect();
    apidog.on(() =>
      json({ success: true, data: [{ name: 'Get user', type: 'apiDetail', api: { id: 2001, method: 'get', path: '/users/{id}' } }, { name: 'Health check' }] })
    );
    const found = (await call('list_endpoints', { search: '/users' })) as Array<{ name: string }>;
    expect(found.map((n) => n.name)).toEqual(['Get user']);
  });

  it('get_endpoint returns one endpoint with its responses', async () => {
    const { apidog, call } = await connect();
    const endpoint = { id: 2001, name: 'Get user', responses: [{ id: 5001, name: 'Success' }] };
    apidog.on(() => json({ success: true, data: endpoint }));

    expect(await call('get_endpoint', { endpointId: 2001 })).toEqual(endpoint);
    expect(apidog.last().method).toBe('GET');
    expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/http-apis/2001');
  });
});

describe('test case tools', () => {
  it('create_test_case needs a category, because Apidog rejects test cases without one', async () => {
    const { apidog, client, call } = await connect();
    const missing = await client.callTool({
      name: 'create_test_case',
      arguments: { apiDetailId: 2001, responseId: '5001', name: 'Creates a user', path: '/users' },
    });
    expect(missing.isError).toBe(true);
    expect(apidog.calls).toHaveLength(0);

    await call('create_test_case', { apiDetailId: 2001, responseId: 5001, name: 'Creates a user', path: '/users', categoryId: 8001 });
    expect(apidog.last().body).toMatchObject({ apiDetailId: 2001, responseId: '5001', categoryId: 8001 });
  });

  it('bulk_create_test_cases needs a category for each test case', async () => {
    const { apidog, client } = await connect();
    const missing = await client.callTool({
      name: 'bulk_create_test_cases',
      arguments: { testCases: [{ apiDetailId: 2001, responseId: '5001', name: 'Creates a user', path: '/users' }] },
    });
    expect(missing.isError).toBe(true);
    expect(apidog.calls).toHaveLength(0);
  });

  it('bulk_create_test_cases creates them one by one and reports each', async () => {
    const { apidog, call } = await connect();
    let next = 9001;
    apidog.on((req) => (req.method === 'POST' ? json({ success: true, data: { id: next++ } }) : undefined));

    const testCases = ['Creates a user', 'Rejects an empty name'].map((name) => ({
      apiDetailId: 2001, responseId: '5001', categoryId: 8001, name, path: '/users',
    }));
    expect(await call('bulk_create_test_cases', { testCases })).toEqual({
      created: [{ name: 'Creates a user', id: 9001 }, { name: 'Rejects an empty name', id: 9002 }],
      failed: [],
    });
    // Apidog's /test-cases/bulk call rejects every body tried, so each one is created on its own.
    expect(apidog.calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      'POST /api/v1/projects/1001/test-cases',
      'POST /api/v1/projects/1001/test-cases',
    ]);
  });

  it('bulk_create_test_cases reports the ones that failed, as an error', async () => {
    const { apidog, client } = await connect();
    let n = 0;
    apidog.on(() => (n++ === 0 ? json({ success: true, data: { id: 9001 } }) : json({ success: false, errorMessage: 'Invalid Parameter' }, 422)));

    const testCases = ['Creates a user', 'Rejects an empty name'].map((name) => ({
      apiDetailId: 2001, responseId: '5001', categoryId: 8001, name, path: '/users',
    }));
    const result = await client.callTool({ name: 'bulk_create_test_cases', arguments: { testCases } });
    expect(result.isError).toBe(true);
    const report = JSON.parse((result.content as Array<{ text: string }>)[0]!.text);
    expect(report.created).toEqual([{ name: 'Creates a user', id: 9001 }]);
    expect(report.failed).toEqual([{ name: 'Rejects an empty name', error: 'HTTP 422: Invalid Parameter' }]);
  });

  it('test case tools only offer fields that Apidog stores', async () => {
    const { client } = await connect();
    const tools = (await client.listTools()).tools;
    const notStored = ['priority', 'status', 'precondition', 'steps', 'expectedResult', 'description'];
    for (const name of ['create_test_case', 'update_test_case']) {
      const fields = Object.keys(tools.find((t) => t.name === name)!.inputSchema.properties ?? {});
      expect({ name, offered: fields.filter((f) => notStored.includes(f)) }).toEqual({ name, offered: [] });
      expect(fields).toContain('tagIds');
    }
  });

  it('list_test_cases filters by endpoint and pages the result', async () => {
    const { apidog, call } = await connect();
    const cases = [1, 2, 3, 4, 5].map((id) => ({ id, apiDetailId: id % 2 === 0 ? 2001 : 2002 }));
    apidog.on(() => json({ success: true, data: cases }));

    expect(await call('list_test_cases', { endpointId: 2002, page: 2, pageSize: 2 })).toEqual({
      total: 3,
      page: 2,
      pageSize: 2,
      pages: 2,
      items: [{ id: 5, apiDetailId: 2002 }],
    });
  });

  it('update_test_case changes only the given fields', async () => {
    const { apidog, call } = await connect();
    apidog.on((req) =>
      req.method === 'GET'
        ? json({ success: true, data: { id: 3001, name: 'Old name', priority: 'P1', precondition: 'Logged in' } })
        : undefined
    );

    await call('update_test_case', { testCaseId: 3001, name: 'New name' });
    expect(apidog.last().method).toBe('PUT');
    expect(apidog.last().body).toEqual({ id: 3001, name: 'New name', priority: 'P1', precondition: 'Logged in' });
  });
});

describe('scenario tools', () => {
  it('update_test_scenario_steps still answers when Apidog sends no content', async () => {
    const { apidog, client } = await connect();
    apidog.on(() => new Response(null, { status: 204 }));
    const result = await client.callTool({ name: 'update_test_scenario_steps', arguments: { scenarioId: 7001, steps: [] } });
    expect(result.isError).toBeUndefined();
    expect(result.content).toEqual([{ type: 'text', text: 'Done. Apidog sent no content back.' }]);
  });

  it('create_scenario_folder sends a form, as the web app does', async () => {
    const { apidog, call } = await connect();
    await call('create_scenario_folder', { name: 'Smoke tests' });
    expect(apidog.last().url.pathname).toBe('/api/v1/api-test/case-folders');
    expect(apidog.last().body).toBe('parentId=0&name=Smoke+tests&ordering=0');
  });
});

describe('import and export tools', () => {
  it('import_openapi returns Apidog’s counters', async () => {
    const { apidog, call } = await connect();
    apidog.on(() => json({ data: { counters, errors: [] } }));
    expect(await call('import_openapi', { input: 'openapi: 3.1.0' })).toEqual({ counters, errors: [] });
  });

  it('import_openapi sends every documented import option', async () => {
    const { apidog, call } = await connect();
    await call('import_openapi', {
      input: 'openapi: 3.1.0',
      targetEndpointFolderId: 4001,
      targetSchemaFolderId: 4002,
      targetBranchId: 3002,
      moduleId: 11,
      updateFolderOfChangedEndpoint: true,
      prependBasePath: true,
    });
    expect(apidog.last().body).toEqual({
      input: 'openapi: 3.1.0',
      options: {
        targetEndpointFolderId: 4001,
        targetSchemaFolderId: 4002,
        targetBranchId: 3002,
        moduleId: 11,
        endpointOverwriteBehavior: 'OVERWRITE_EXISTING',
        schemaOverwriteBehavior: 'OVERWRITE_EXISTING',
        updateFolderOfChangedEndpoint: true,
        prependBasePath: true,
        deleteUnmatchedResources: false,
      },
    });
  });

  it('imports into the branch from APIDOG_BRANCH_ID unless another one is given', async () => {
    const { apidog, call } = await connect({ ...testConfig, branchId: '3001' });
    await call('import_openapi', { input: 'openapi: 3.1.0' });
    expect((apidog.last().body as { options: { targetBranchId?: number } }).options.targetBranchId).toBe(3001);

    await call('import_openapi', { input: 'openapi: 3.1.0', targetBranchId: 3002 });
    expect((apidog.last().body as { options: { targetBranchId?: number } }).options.targetBranchId).toBe(3002);
  });

  it('import_endpoint wraps one operation in a small OpenAPI document', async () => {
    const { apidog, call } = await connect();
    await call('import_endpoint', { method: 'get', path: '/users/{id}', summary: 'Get user', targetEndpointFolderId: 4001 });

    const body = apidog.last().body as { input: string; options: Record<string, unknown> };
    expect(JSON.parse(body.input)).toEqual({
      openapi: '3.1.0',
      info: { title: 'MCP Import', version: '1.0.0' },
      paths: { '/users/{id}': { get: { summary: 'Get user', responses: { '200': { description: 'OK' } } } } },
    });
    expect(body.options).toMatchObject({ targetEndpointFolderId: 4001, schemaOverwriteBehavior: 'KEEP_EXISTING' });
  });

  it('import_endpoint puts the endpoint in a folder path, moving it if it already exists', async () => {
    const { apidog, call } = await connect();
    await call('import_endpoint', { method: 'post', path: '/users', folder: 'Users/Admin' });

    const body = apidog.last().body as { input: string; options: Record<string, unknown> };
    expect(JSON.parse(body.input).paths['/users'].post['x-apidog-folder']).toBe('Users/Admin');
    expect(body.options['updateFolderOfChangedEndpoint']).toBe(true);
  });

  it('import_schema wraps one schema in a small OpenAPI document', async () => {
    const { apidog, call } = await connect();
    const schema = { type: 'object', properties: { id: { type: 'integer' } } };
    await call('import_schema', { name: 'User', schema });

    const body = apidog.last().body as { input: string; options: Record<string, unknown> };
    expect(JSON.parse(body.input).components).toEqual({ schemas: { User: schema } });
    expect(body.options).toMatchObject({ endpointOverwriteBehavior: 'KEEP_EXISTING' });
  });

  it('import_postman_collection sends the collection to the public API', async () => {
    const { apidog, call } = await connect();
    apidog.on(() => json({ data: { counters, errors: [] } }));
    const collection = JSON.stringify({ info: { name: 'Example', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [] });

    expect(await call('import_postman_collection', { collection, targetEndpointFolderId: 4001 })).toEqual({ counters, errors: [] });
    const request = apidog.last();
    expect(request.method).toBe('POST');
    expect(request.url.pathname).toBe('/v1/projects/1001/import-postman-collection');
    expect(request.headers['x-apidog-api-version']).toBe('2024-03-28');
    expect(request.body).toEqual({
      input: collection,
      options: {
        targetEndpointFolderId: 4001,
        endpointOverwriteBehavior: 'OVERWRITE_EXISTING',
        endpointCaseOverwriteBehavior: 'OVERWRITE_EXISTING',
      },
    });
  });

  it('export_openapi returns the exported document', async () => {
    const { apidog, call } = await connect();
    const spec = { openapi: '3.1.0', info: { title: 'Example', version: '1.0.0' }, paths: {} };
    apidog.on(() => json(spec));
    expect(await call('export_openapi')).toEqual(spec);
  });

  it('export_openapi sends every documented export option', async () => {
    const { apidog, call } = await connect({ ...testConfig, branchId: '3001' });
    await call('export_openapi', {
      scopeType: 'SELECTED_FOLDERS',
      selectedFolderIds: [4001],
      excludedByTags: ['internal'],
      addFoldersToTags: true,
      includeApidogExtensionProperties: true,
      environmentIds: [6001],
      moduleId: 11,
    });
    expect(apidog.last().body).toEqual({
      scope: { type: 'SELECTED_FOLDERS', selectedFolderIds: [4001], excludedByTags: ['internal'] },
      options: { addFoldersToTags: true, includeApidogExtensionProperties: true },
      oasVersion: '3.1',
      exportFormat: 'JSON',
      environmentIds: [6001],
      branchId: 3001,
      moduleId: 11,
    });
  });

  it('export_openapi returns a YAML export as plain text', async () => {
    const { apidog, client } = await connect();
    apidog.on(() => new Response('openapi: 3.1.0\n', { status: 200 }));
    const result = await client.callTool({ name: 'export_openapi', arguments: { exportFormat: 'YAML' } });
    expect(result.content).toEqual([{ type: 'text', text: 'openapi: 3.1.0\n' }]);
  });
});
