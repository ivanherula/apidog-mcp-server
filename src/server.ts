import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApidogClient, type ClientDeps } from './client.js';
import type { Config } from './types.js';
import { registerSpecTools } from './tools/spec.js';
import { registerTestCaseTools } from './tools/test-cases.js';
import { registerTestScenarioTools } from './tools/test-scenarios.js';
import { registerTestSuiteTools } from './tools/test-suites.js';
import { registerTestDataTools } from './tools/test-data.js';
import { registerRunnerTools } from './tools/runners.js';
import { registerImportExportTools } from './tools/import-export.js';
import { registerProjectTools } from './tools/project.js';
import { VERSION } from './version.js';

export function createServer(config: Config, deps: ClientDeps = {}): McpServer {
  const client = new ApidogClient(config, deps);
  const server = new McpServer({ name: 'apidog-mcp-server', version: VERSION });

  registerSpecTools(server, client);
  registerProjectTools(server, client);
  registerTestCaseTools(server, client);
  registerTestScenarioTools(server, client);
  registerTestSuiteTools(server, client);
  registerTestDataTools(server, client);
  registerRunnerTools(server, client);
  registerImportExportTools(server, client);

  return server;
}
