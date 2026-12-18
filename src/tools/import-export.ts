import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/import-export.js';
import { toolResult, toolError, READ_ONLY, DESTRUCTIVE } from '../results.js';
import type { OverwriteBehavior } from '../types.js';

const overwriteBehaviorEnum = z
  .enum(['OVERWRITE_EXISTING', 'AUTO_MERGE', 'KEEP_EXISTING', 'CREATE_NEW'])
  .optional()
  .describe('How to handle existing resources');

export function registerImportExportTools(server: McpServer, client: ApidogClient): void {
  // ── import_openapi ──────────────────────────────────────────────────
  server.registerTool(
    'import_openapi',
    {
      description: 'Import a full OpenAPI/Swagger spec (JSON or YAML string) into the project. Use this to create or update endpoints and schemas in bulk. To import from a URL use import_endpoints_from_url instead.',
      inputSchema: {
        input: z
          .string()
          .describe('OpenAPI spec as a raw JSON or YAML string (Swagger 2.0, OpenAPI 3.0, or 3.1)'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where imported endpoints will be placed (root if omitted)'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where imported schemas will be placed (root if omitted)'),
        endpointOverwriteBehavior: overwriteBehaviorEnum.describe(
          'How to handle existing endpoints (default: OVERWRITE_EXISTING)'
        ),
        schemaOverwriteBehavior: overwriteBehaviorEnum.describe(
          'How to handle existing schemas (default: OVERWRITE_EXISTING)'
        ),
        deleteUnmatchedResources: z
          .boolean()
          .optional()
          .describe('Delete endpoints/schemas not present in the imported spec (default: false)'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const result = await api.importOpenApi(client, {
          input: args.input,
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            targetSchemaFolderId: args.targetSchemaFolderId,
            endpointOverwriteBehavior:
              (args.endpointOverwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior:
              (args.schemaOverwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
            deleteUnmatchedResources: args.deleteUnmatchedResources ?? false,
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── export_openapi ──────────────────────────────────────────────────
  server.registerTool(
    'export_openapi',
    {
      description: 'Export the project API spec in OpenAPI format. Returns the full spec or a filtered subset.',
      inputSchema: {
        scopeType: z
          .enum(['ALL', 'SELECTED_ENDPOINTS', 'SELECTED_FOLDERS', 'SELECTED_TAGS'])
          .optional()
          .describe('Scope of export (default: ALL)'),
        selectedEndpointIds: z
          .array(z.coerce.number())
          .optional()
          .describe('Endpoint IDs to export (when scopeType is SELECTED_ENDPOINTS)'),
        selectedFolderIds: z
          .array(z.coerce.number())
          .optional()
          .describe('Folder IDs to export (when scopeType is SELECTED_FOLDERS)'),
        selectedTags: z
          .array(z.string())
          .optional()
          .describe('Tags to export (when scopeType is SELECTED_TAGS)'),
        oasVersion: z.enum(['3.0', '3.1', '2.0']).optional().describe('OpenAPI version (default: 3.1)'),
        exportFormat: z.enum(['JSON', 'YAML']).optional().describe('Output format (default: JSON)'),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      try {
        const result = await api.exportOpenApi(client, {
          scope: {
            type: args.scopeType ?? 'ALL',
            selectedEndpointIds: args.selectedEndpointIds,
            selectedFolderIds: args.selectedFolderIds,
            selectedTags: args.selectedTags,
          },
          oasVersion: args.oasVersion ?? '3.1',
          exportFormat: args.exportFormat ?? 'JSON',
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── import_endpoint ─────────────────────────────────────────────────
  server.registerTool(
    'import_endpoint',
    {
      description: 'Import a single API endpoint by wrapping it into a minimal OpenAPI 3.1 spec and importing it. Convenient for adding or updating one endpoint at a time without providing a full spec.',
      inputSchema: {
        method: z.enum(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']).describe('HTTP method'),
        path: z.string().describe('Endpoint path (e.g., /api/v1/users/{id})'),
        summary: z.string().optional().describe('Short summary'),
        description: z.string().optional().describe('Detailed description'),
        tags: z.array(z.string()).optional().describe('Tags — note: tags become sub-folders in Apidog. Omit to land directly in targetEndpointFolderId.'),
        parameters: z.array(z.record(z.unknown())).optional().describe('OpenAPI parameter objects'),
        requestBody: z.record(z.unknown()).optional().describe('OpenAPI requestBody object'),
        responses: z.record(z.unknown()).optional().describe('OpenAPI responses object (defaults to {"200": {"description": "OK"}})'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where the endpoint will be placed'),
        overwriteBehavior: overwriteBehaviorEnum.describe('How to handle an existing endpoint with the same path/method (default: OVERWRITE_EXISTING)'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const operation: Record<string, unknown> = {};
        if (args.summary) operation.summary = args.summary;
        if (args.description) operation.description = args.description;
        if (args.tags) operation.tags = args.tags;
        if (args.parameters) operation.parameters = args.parameters;
        if (args.requestBody) operation.requestBody = args.requestBody;
        operation.responses = args.responses ?? { '200': { description: 'OK' } };

        const spec = {
          openapi: '3.1.0',
          info: { title: 'MCP Import', version: '1.0.0' },
          paths: {
            [args.path]: {
              [args.method]: operation,
            },
          },
        };

        const result = await api.importOpenApi(client, {
          input: JSON.stringify(spec),
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            endpointOverwriteBehavior:
              (args.overwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior: 'KEEP_EXISTING',
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── import_schema ───────────────────────────────────────────────────
  server.registerTool(
    'import_schema',
    {
      description: 'Import a single data model/schema by wrapping it into a minimal OpenAPI spec and importing it.',
      inputSchema: {
        name: z.string().describe('Schema name (e.g., UserResponse)'),
        schema: z.record(z.unknown()).describe('JSON Schema definition object'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where the schema will be placed'),
        overwriteBehavior: overwriteBehaviorEnum.describe('How to handle an existing schema with the same name (default: OVERWRITE_EXISTING)'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const spec = {
          openapi: '3.1.0',
          info: { title: 'MCP Import', version: '1.0.0' },
          paths: {},
          components: {
            schemas: {
              [args.name]: args.schema,
            },
          },
        };

        const result = await api.importOpenApi(client, {
          input: JSON.stringify(spec),
          options: {
            targetSchemaFolderId: args.targetSchemaFolderId,
            endpointOverwriteBehavior: 'KEEP_EXISTING',
            schemaOverwriteBehavior:
              (args.overwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── import_endpoints_from_url ───────────────────────────────────────
  server.registerTool(
    'import_endpoints_from_url',
    {
      description: 'Import an OpenAPI/Swagger spec from a remote URL into the project.',
      inputSchema: {
        url: z.string().describe('URL pointing to an OpenAPI/Swagger file (JSON or YAML)'),
        username: z.string().optional().describe('Basic auth username (if the URL requires authentication)'),
        password: z.string().optional().describe('Basic auth password (if the URL requires authentication)'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where imported endpoints will be placed'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where imported schemas will be placed'),
        endpointOverwriteBehavior: overwriteBehaviorEnum.describe('How to handle existing endpoints (default: OVERWRITE_EXISTING)'),
        schemaOverwriteBehavior: overwriteBehaviorEnum.describe('How to handle existing schemas (default: OVERWRITE_EXISTING)'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const input: { url: string; basicAuth?: { username: string; password: string } } = {
          url: args.url,
        };
        if (args.username && args.password) {
          input.basicAuth = { username: args.username, password: args.password };
        }

        const result = await api.importOpenApi(client, {
          input,
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            targetSchemaFolderId: args.targetSchemaFolderId,
            endpointOverwriteBehavior:
              (args.endpointOverwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior:
              (args.schemaOverwriteBehavior as OverwriteBehavior) ?? 'OVERWRITE_EXISTING',
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
