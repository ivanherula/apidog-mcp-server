import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/test-suites.js';
import { toolResult, toolError, READ_ONLY, ADDITIVE, DESTRUCTIVE } from '../results.js';

export function registerTestSuiteTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_test_suites',
    {
      description: 'List all test suites (compact summary: id, name, folderId, priority, tags, description, ordering, status)',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const data = await api.listTestSuites(client);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_test_suite',
    {
      description: 'Get a test suite by ID with its items',
      inputSchema: {
        suiteId: z.coerce.number().describe('Test suite ID'),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      try {
        const data = await api.getTestSuite(client, args.suiteId);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'create_test_suite',
    {
      description: 'Create a new test suite for CI grouping',
      inputSchema: {
        name: z.string().describe('Suite name'),
        folderId: z.coerce.number().default(0).describe('Folder ID (0 for root)'),
        description: z.string().default('').describe('Description'),
        priority: z.coerce.number().default(2).describe('Priority (1=high, 2=medium, 3=low)'),
        tags: z.array(z.string()).default([]).describe('Tag names'),
        ordering: z.coerce.number().default(0).describe('Sort order'),
        environmentId: z.coerce.number().optional().describe('Default environment ID'),
        runnerId: z.coerce.number().default(0).describe('Default runner ID'),
      },
      annotations: ADDITIVE,
    },
    async ({ name, folderId, description, priority, tags, ordering, environmentId, runnerId }) => {
      try {
        const body: Record<string, unknown> = {
          folderId,
          name,
          priority,
          tags,
          ordering,
          description,
          options: {
            runnerId,
            ...(environmentId !== undefined ? { environmentId } : {}),
          },
        };
        const data = await api.createTestSuite(client, body);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'update_test_suite',
    {
      description: 'Update a test suite (merge update — fetches current state first)',
      inputSchema: {
        suiteId: z.coerce.number().describe('Test suite ID to update'),
        name: z.string().optional().describe('New name'),
        description: z.string().optional().describe('New description'),
        items: z.array(z.record(z.string(), z.unknown())).optional().describe('New suite items'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const { suiteId, ...fields } = args;
        const current = await api.getTestSuite(client, suiteId) as Record<string, unknown>;
        const body: Record<string, unknown> = { ...current };
        for (const [k, v] of Object.entries(fields)) {
          if (v !== undefined) body[k] = v;
        }
        const data = await api.updateTestSuite(client, suiteId, body);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_test_suite',
    {
      description: 'Delete a test suite by ID',
      inputSchema: {
        suiteId: z.coerce.number().describe('Test suite ID to delete'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        await api.deleteTestSuite(client, args.suiteId);
        return toolResult({ success: true, message: `Test suite ${args.suiteId} deleted` });
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'create_suite_folder',
    {
      description: 'Create a folder for organizing test suites',
      inputSchema: {
        name: z.string().describe('Folder name'),
        parentId: z.coerce.number().default(0).describe('Parent folder ID (0 for root)'),
        ordering: z.coerce.number().default(0).describe('Sort order'),
      },
      annotations: ADDITIVE,
    },
    async (args) => {
      try {
        const data = await api.createSuiteFolder(client, args);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_suite_folder',
    {
      description: 'Delete a test suite folder',
      inputSchema: {
        folderId: z.coerce.number().describe('Folder ID to delete'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        await api.deleteSuiteFolder(client, args.folderId);
        return toolResult({ success: true, message: `Suite folder ${args.folderId} deleted` });
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
