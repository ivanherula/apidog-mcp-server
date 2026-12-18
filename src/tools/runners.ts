import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ApidogClient } from '../client.js';
import * as api from '../api/runners.js';
import { toolResult, toolError, READ_ONLY } from '../results.js';

export function registerRunnerTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_runners',
    {
      description: 'List self-hosted test runners',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.listRunners(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
