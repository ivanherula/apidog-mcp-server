import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../../src/server.js';
import type { Config } from '../../src/types.js';
import { fakeApidog, testConfig } from './fake-apidog.js';

/** Starts the real MCP server against a fake Apidog and connects an MCP client to it, all in memory. */
export async function connect(config: Config = testConfig) {
  const apidog = fakeApidog();
  const server = createServer(config, { fetch: apidog.fetch });
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  /** Calls a tool and returns the parsed JSON it answered with. Fails the test if the tool reported an error. */
  async function call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as Array<{ type: string; text: string }>)[0]?.text ?? '';
    if (result.isError) throw new Error(`${name} failed: ${text}`);
    return JSON.parse(text);
  }

  return { apidog, client, call };
}
