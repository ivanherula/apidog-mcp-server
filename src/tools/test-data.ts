import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/test-data.js';
import { toolResult, toolError, READ_ONLY, ADDITIVE, DESTRUCTIVE } from '../results.js';

export function registerTestDataTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_test_data',
    {
      description: 'List test data records for a test case. Returns metadata but not the actual data rows — use get_test_data for that.',
      inputSchema: {
        entityId: z.coerce.number().describe('The test case ID to list test data for'),
      },
      annotations: READ_ONLY,
    },
    async ({ entityId }) => {
      try {
        const data = await api.listTestData(client, {
          entityId: String(entityId),
        });
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_test_data',
    {
      description: 'Get a specific test data record including the CSV data rows and column definitions',
      inputSchema: {
        testDataId: z.coerce.number().describe('Test data record ID'),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      try {
        const data = await api.getTestData(client, args.testDataId);
        return toolResult(data);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'create_test_data',
    {
      description: 'Create a test data record for a test case. The data field is CSV-formatted: first line is the column header, subsequent lines are values.',
      inputSchema: {
        relatedId: z.coerce.number().describe('The test case ID to attach this test data to'),
        environmentId: z.coerce.number().default(0).describe('Environment ID (0 = all environments)'),
        data: z.string().describe('CSV-formatted data. First line is header, subsequent lines are values.'),
        columns: z.record(z.string(), z.unknown()).describe('Column definitions matching the header names in the data field'),
      },
      annotations: ADDITIVE,
    },
    async ({ relatedId, environmentId, data, columns }) => {
      try {
        const body = {
          relatedId,
          dataSetId: 0,
          environmentId,
          data,
          columns,
          relatedType: 2,
        };
        const result = await api.createTestData(client, body);
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'update_test_data',
    {
      description: 'Update an existing test data record (merge update — fetches current state first)',
      inputSchema: {
        testDataId: z.coerce.number().describe('Test data record ID to update'),
        data: z.string().optional().describe('Updated CSV data (header + rows)'),
        columns: z.record(z.string(), z.unknown()).optional().describe('Updated column definitions'),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ testDataId, ...fields }) => {
      try {
        const current = await api.getTestData(client, testDataId) as Record<string, unknown>;
        const body: Record<string, unknown> = {
          id: current.id,
          relatedId: current.relatedId,
          dataSetId: current.dataSetId,
          environmentId: current.environmentId,
          data: current.data,
          columns: current.columns,
        };
        for (const [k, v] of Object.entries(fields)) {
          if (v !== undefined) body[k] = v;
        }
        const result = await api.updateTestData(client, testDataId, body);
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_test_data',
    {
      description: 'Delete a test data record by ID',
      inputSchema: {
        testDataId: z.coerce.number().describe('Test data record ID to delete'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        await api.deleteTestData(client, args.testDataId);
        return toolResult({ success: true, message: `Test data ${args.testDataId} deleted` });
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
