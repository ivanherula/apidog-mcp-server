import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { connect } from './helpers/connect.js';
import { json } from './helpers/fake-apidog.js';

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

// People allow these names in their MCP client settings (e.g. mcp__apidog__list_endpoints). Renaming one breaks them.
const toolsInVersion012 = [
  'list_environments', 'list_endpoints', 'get_endpoint_statistics', 'list_test_case_categories', 'list_test_case_tags',
  'list_test_cases', 'get_test_case', 'create_test_case', 'bulk_create_test_cases', 'update_test_case', 'delete_test_case',
  'list_test_scenarios', 'get_test_scenario_steps', 'create_test_scenario', 'update_test_scenario_steps',
  'delete_test_scenario', 'create_scenario_folder', 'delete_scenario_folder',
  'list_test_suites', 'get_test_suite', 'create_test_suite', 'update_test_suite', 'delete_test_suite',
  'create_suite_folder', 'delete_suite_folder',
  'list_test_data', 'get_test_data', 'create_test_data', 'update_test_data', 'delete_test_data',
  'list_runners',
  'import_openapi', 'export_openapi', 'import_endpoint', 'import_schema', 'import_endpoints_from_url',
];

describe('MCP server', () => {
  it('reports the version from package.json', async () => {
    const { client } = await connect();
    expect(client.getServerVersion()?.version).toBe(packageJson.version);
  });

  it('keeps every tool name from version 0.1.2', async () => {
    const { client } = await connect();
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(toolsInVersion012));
  });

  it('documents every tool in the README, with the right count', async () => {
    const { client } = await connect();
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    const documented = [...readme.matchAll(/^- `([a-z_]+)` —/gm)].map((m) => m[1]).sort();
    expect(documented).toEqual(names);
    expect(readme).toContain(`## Tools (${names.length})`);
  });

  it('marks each tool as read-only, additive or destructive', async () => {
    const { client } = await connect();
    for (const tool of (await client.listTools()).tools) {
      const { readOnlyHint, destructiveHint } = tool.annotations ?? {};
      if (/^(list|get)_/.test(tool.name) || tool.name === 'export_openapi') {
        expect({ name: tool.name, readOnlyHint }).toEqual({ name: tool.name, readOnlyHint: true });
      } else if (/^(bulk_)?create_/.test(tool.name)) {
        expect({ name: tool.name, readOnlyHint, destructiveHint }).toEqual({ name: tool.name, readOnlyHint: false, destructiveHint: false });
      } else {
        // update_*, delete_* and import_* can overwrite or remove what is already in the project.
        expect({ name: tool.name, readOnlyHint, destructiveHint }).toEqual({ name: tool.name, readOnlyHint: false, destructiveHint: true });
      }
    }
  });

  it('flags a failed call as an error, with Apidog’s message', async () => {
    const { apidog, client } = await connect();
    apidog.on(() => json({ success: false, errorMessage: 'Test case not found' }, 404));

    const result = await client.callTool({ name: 'get_test_case', arguments: { testCaseId: 1001 } });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('Test case not found');
  });

  it('accepts IDs sent as strings', async () => {
    const { apidog, call } = await connect();
    await call('get_test_case', { testCaseId: '2001' });
    expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/test-cases/2001');
  });
});
