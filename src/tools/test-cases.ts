import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/test-cases.js';
import { toolResult, toolError, READ_ONLY, ADDITIVE, DESTRUCTIVE } from '../results.js';

// An Apidog test case is a saved request for one endpoint and one of its responses. It has no priority, status,
// precondition, steps, expected result or description: Apidog drops those, so the tools don't offer them.
const newTestCase = {
  apiDetailId: z.coerce.number().describe('Endpoint ID (from list_endpoints)'),
  responseId: z.coerce.string().describe('ID of the endpoint response this case expects (from get_endpoint). Sent as a string.'),
  categoryId: z.coerce.number().describe('Category ID, from list_test_case_categories (Apidog requires one)'),
  name: z.string().describe('Test case name'),
  path: z.string().describe('Endpoint path (e.g. /users/{id})'),
  type: z.string().optional().describe('Test case type'),
  tagIds: z.array(z.coerce.number()).optional().describe('Tag IDs, from list_test_case_tags'),
};

export function registerTestCaseTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_test_cases',
    {
      description:
        'List test cases (id, name, type, apiDetailId, categoryId, tagIds). Supports filtering by endpoint and ' +
        'pagination. Use get_test_case for full details.',
      inputSchema: {
        endpointId: z.coerce.number().optional().describe('Filter by API endpoint ID (apiDetailId)'),
        page: z.coerce.number().int().min(1).default(1).describe('Page number (1-based)'),
        pageSize: z.coerce.number().int().min(1).max(200).default(100).describe('Results per page (max 200)'),
      },
      annotations: READ_ONLY,
    },
    async ({ endpointId, page, pageSize }) => {
      try {
        let data = (await api.listTestCases(client, {
          fields: 'id,name,type,apiDetailId,categoryId,tagIds',
        })) as Array<Record<string, unknown>>;

        if (endpointId !== undefined) {
          data = data.filter((tc) => tc['apiDetailId'] === endpointId);
        }

        const total = data.length;
        const start = (page - 1) * pageSize;
        return toolResult({
          total,
          page,
          pageSize,
          pages: Math.ceil(total / pageSize),
          items: data.slice(start, start + pageSize),
        });
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_test_case',
    {
      description: 'Get full details of a single test case by ID: its request parameters, body, processors and tags',
      inputSchema: {
        testCaseId: z.coerce.number().describe('Test case ID'),
      },
      annotations: READ_ONLY,
    },
    async ({ testCaseId }) => {
      try {
        return toolResult(await api.getTestCase(client, testCaseId));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'create_test_case',
    {
      description:
        'Create a test case for an endpoint. Needs apiDetailId (from list_endpoints), responseId (from get_endpoint) ' +
        'and categoryId (from list_test_case_categories).',
      inputSchema: newTestCase,
      annotations: ADDITIVE,
    },
    async (args) => {
      try {
        return toolResult(await api.createTestCase(client, args));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'bulk_create_test_cases',
    {
      description:
        'Create several test cases in one call. Each is created on its own; the answer lists the ones created and ' +
        'the ones that failed.',
      inputSchema: {
        testCases: z.array(z.object(newTestCase)).min(1).describe('Test cases to create'),
      },
      annotations: ADDITIVE,
    },
    async ({ testCases }) => {
      // Apidog's /test-cases/bulk call rejects every request body tried, so this calls the single create per case.
      const created: Array<{ name: string; id: unknown }> = [];
      const failed: Array<{ name: string; error: string }> = [];
      for (const testCase of testCases) {
        try {
          const result = (await api.createTestCase(client, testCase)) as { id?: unknown } | undefined;
          created.push({ name: testCase.name, id: result?.id });
        } catch (err) {
          failed.push({ name: testCase.name, error: err instanceof Error ? err.message : String(err) });
        }
      }
      const report = toolResult({ created, failed });
      return failed.length > 0 ? { ...report, isError: true as const } : report;
    }
  );

  server.registerTool(
    'update_test_case',
    {
      description: 'Update a test case: fetches it, changes only the fields you give, and saves it',
      inputSchema: {
        testCaseId: z.coerce.number().describe('Test case ID to update'),
        name: z.string().optional().describe('New name'),
        categoryId: z.coerce.number().optional().describe('New category ID'),
        type: z.string().optional().describe('New type'),
        tagIds: z.array(z.coerce.number()).optional().describe('New tag IDs'),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ testCaseId, ...fields }) => {
      try {
        const current = (await api.getTestCase(client, testCaseId)) as Record<string, unknown>;
        const body: Record<string, unknown> = { ...current };
        for (const [k, v] of Object.entries(fields)) {
          if (v !== undefined) body[k] = v;
        }
        return toolResult(await api.updateTestCase(client, testCaseId, body));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_test_case',
    {
      description: 'Delete a test case by ID',
      inputSchema: {
        testCaseId: z.coerce.number().describe('Test case ID to delete'),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ testCaseId }) => {
      try {
        await api.deleteTestCase(client, testCaseId);
        return toolResult({ success: true, message: `Test case ${testCaseId} deleted` });
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
