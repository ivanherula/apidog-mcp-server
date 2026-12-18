import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { configFromEnv } from '../src/config.js';

const read = (file: string) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const pkg = read('package.json') as { name: string; version: string; mcpName: string };
const server = read('server.json') as {
  $schema: string;
  name: string;
  title: string;
  description: string;
  version: string;
  repository: { url: string; source: string };
  packages: Array<{
    registryType: string;
    identifier: string;
    version: string;
    transport: { type: string };
    environmentVariables: Array<{ name: string; isRequired?: boolean; isSecret?: boolean; default?: string }>;
  }>;
};
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

// server.json is this server's listing in the official MCP Registry (registry.modelcontextprotocol.io).
describe('server.json', () => {
  it('uses the GitHub namespace that package.json claims', () => {
    expect(pkg.mcpName).toBe('io.github.ivanherula/apidog-mcp-server');
    expect(server.name).toBe(pkg.mcpName);
  });

  it('lists the npm package at the version in package.json', () => {
    expect(server.version).toBe(pkg.version);
    expect(server.packages).toHaveLength(1);
    expect(server.packages[0]).toMatchObject({
      registryType: 'npm',
      identifier: pkg.name,
      version: pkg.version,
      transport: { type: 'stdio' },
    });
  });

  it('follows the registry limits and says it is unofficial', () => {
    expect(server.$schema).toBe('https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json');
    expect(server.description.length).toBeLessThanOrEqual(100);
    expect(server.title.length).toBeLessThanOrEqual(100);
    expect(server.title).toMatch(/unofficial/i);
    expect(server.repository).toEqual({ url: 'https://github.com/ivanherula/apidog-mcp-server', source: 'github' });
  });

  it('describes the same settings as the README', () => {
    const fromReadme = [...readme.matchAll(/^\| `(APIDOG_[A-Z_]+)` \|/gm)].map((m) => m[1]).sort();
    const listed = server.packages[0]!.environmentVariables.map((v) => v.name).sort();
    expect(listed).toEqual(fromReadme);
  });

  it('marks exactly the settings the server cannot start without as required, and the token as secret', () => {
    const vars = server.packages[0]!.environmentVariables;
    const required = vars.filter((v) => v.isRequired).map((v) => v.name).sort();
    expect(required).toEqual(['APIDOG_ACCESS_TOKEN', 'APIDOG_PROJECT_ID']);
    for (const name of required) {
      const env = Object.fromEntries(required.filter((n) => n !== name).map((n) => [n, 'x']));
      expect(() => configFromEnv(env)).toThrow(name);
    }
    expect(vars.filter((v) => v.isSecret).map((v) => v.name)).toEqual(['APIDOG_ACCESS_TOKEN']);
  });

  it('gives the same defaults as the server', () => {
    const defaults = configFromEnv({ APIDOG_ACCESS_TOKEN: 'x', APIDOG_PROJECT_ID: '1001' });
    const byName = Object.fromEntries(server.packages[0]!.environmentVariables.map((v) => [v.name, v.default]));
    expect(byName['APIDOG_BASE_URL']).toBe(defaults.baseUrl);
    expect(byName['APIDOG_API_VERSION']).toBe(defaults.apiVersion);
    expect(byName['APIDOG_TIMEOUT_MS']).toBe(String(defaults.timeoutMs));
  });
});

describe('README', () => {
  it('says the project is not affiliated with Apidog', () => {
    expect(readme).toMatch(/not (made by or )?affiliated with Apidog/i);
  });
});
