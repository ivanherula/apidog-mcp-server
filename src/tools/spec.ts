import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/spec.js';
import { toolResult, toolError, READ_ONLY } from '../results.js';

export function registerSpecTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_environments',
    {
      description: 'List all environments (DEV, TEST, PROD, etc.) with their base URLs',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.listEnvironments(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_endpoints',
    {
      description:
        'List the endpoint tree: folders, endpoints and their saved cases. An endpoint node has its ID in api.id; ' +
        'a folder node has its ID in folder.id (use it as targetEndpointFolderId). Filter with moduleId, or with ' +
        'search, which matches names and paths.',
      inputSchema: {
        moduleId: z.coerce.number().optional().describe('Filter by module ID to reduce response size'),
        search: z.string().optional().describe('Filter by part of a name or path (case-insensitive)'),
      },
      annotations: READ_ONLY,
    },
    async ({ moduleId, search }) => {
      try {
        let data = await api.listApiEndpoints(client) as Array<Record<string, unknown>>;

        if (moduleId !== undefined) {
          data = filterByModule(data, moduleId);
        }
        if (search) {
          data = filterByName(data, search);
        }

        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_endpoint',
    {
      description:
        'Get one endpoint with its full definition: path, method, parameters, request body and responses. ' +
        'A response\'s id is the responseId that create_test_case needs.',
      inputSchema: {
        endpointId: z.coerce.number().describe('Endpoint ID (from list_endpoints)'),
      },
      annotations: READ_ONLY,
    },
    async ({ endpointId }) => {
      try {
        return toolResult(await api.getEndpoint(client, endpointId));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_endpoint_statistics',
    {
      description: 'Get endpoint test coverage statistics',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.getEndpointStatistics(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_test_case_categories',
    {
      description: 'List all test case categories (folder tree)',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.listTestCaseCategories(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_test_case_tags',
    {
      description: 'List all test case tags',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.listTestCaseTags(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );
}

interface TreeNode {
  name?: string;
  moduleId?: number;
  children?: TreeNode[];
  [key: string]: unknown;
}

function filterByModule(items: TreeNode[], moduleId: number): TreeNode[] {
  return items
    .map((item) => {
      if (item.children?.length) {
        const filtered = filterByModule(item.children, moduleId);
        if (filtered.length > 0) return { ...item, children: filtered };
      }
      if (item.moduleId === moduleId) return item;
      return null;
    })
    .filter((item): item is TreeNode => item !== null);
}

function filterByName(items: TreeNode[], search: string): TreeNode[] {
  const lower = search.toLowerCase();
  return items
    .map((item) => {
      if (item.children?.length) {
        const filtered = filterByName(item.children, search);
        if (filtered.length > 0) return { ...item, children: filtered };
      }
      const path = typeof item.api === 'object' && item.api !== null ? String((item.api as { path?: unknown }).path ?? '') : '';
      if ((item.name ?? '').toLowerCase().includes(lower) || path.toLowerCase().includes(lower)) return item;
      return null;
    })
    .filter((item): item is TreeNode => item !== null);
}
