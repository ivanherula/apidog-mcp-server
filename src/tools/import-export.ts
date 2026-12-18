import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/import-export.js';
import { toolResult, toolError, READ_ONLY, DESTRUCTIVE } from '../results.js';

// These tools use Apidog's documented public API: https://openapi.apidog.io/import-export-1328063f0

const overwriteBehavior = z
  .enum(['OVERWRITE_EXISTING', 'AUTO_MERGE', 'KEEP_EXISTING', 'CREATE_NEW'])
  .optional();

const targetBranchId = z.coerce
  .number()
  .optional()
  .describe('Branch to import into (default: APIDOG_BRANCH_ID if set, otherwise the main branch)');

const moduleId = z.coerce
  .number()
  .optional()
  .describe('Module to import into (default: the default module). Endpoints in list_endpoints show their moduleId.');

const updateFolderOfChangedEndpoint = z
  .boolean()
  .optional()
  .describe('Move endpoints that already exist into the folder the import gives them (default: false)');

/** A tiny OpenAPI 3.1 document around one endpoint or schema. */
function wrapInSpec(parts: { paths?: Record<string, unknown>; components?: Record<string, unknown> }): string {
  return JSON.stringify({
    openapi: '3.1.0',
    info: { title: 'MCP Import', version: '1.0.0' },
    paths: parts.paths ?? {},
    ...(parts.components ? { components: parts.components } : {}),
  });
}

/** Leaves out options that were not given, so Apidog uses its own defaults. */
function definedOnly<T extends Record<string, unknown>>(values: T): Partial<T> | undefined {
  const entries = Object.entries(values).filter(([, v]) => v !== undefined);
  return entries.length > 0 ? (Object.fromEntries(entries) as Partial<T>) : undefined;
}

export function registerImportExportTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'import_openapi',
    {
      description:
        'Import a full OpenAPI/Swagger spec (JSON or YAML string) into the project, to create or update endpoints and ' +
        'schemas in bulk. To import from a URL use import_endpoints_from_url instead.',
      inputSchema: {
        input: z.string().describe('OpenAPI spec as a raw JSON or YAML string (Swagger 2.0, OpenAPI 3.0, or 3.1)'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where imported endpoints will be placed (root if omitted)'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where imported schemas will be placed (root if omitted)'),
        targetBranchId,
        moduleId,
        endpointOverwriteBehavior: overwriteBehavior.describe('How to handle existing endpoints (default: OVERWRITE_EXISTING)'),
        schemaOverwriteBehavior: overwriteBehavior.describe('How to handle existing schemas (default: OVERWRITE_EXISTING)'),
        updateFolderOfChangedEndpoint,
        prependBasePath: z.boolean().optional().describe('Add the spec\'s base path to every endpoint path (default: false)'),
        deleteUnmatchedResources: z
          .boolean()
          .optional()
          .describe('Delete endpoints and schemas that are not in the imported spec (default: false)'),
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
            targetBranchId: args.targetBranchId ?? client.branch,
            moduleId: args.moduleId,
            endpointOverwriteBehavior: args.endpointOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior: args.schemaOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            updateFolderOfChangedEndpoint: args.updateFolderOfChangedEndpoint,
            prependBasePath: args.prependBasePath,
            deleteUnmatchedResources: args.deleteUnmatchedResources ?? false,
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'export_openapi',
    {
      description: 'Export the project API spec in OpenAPI format: the whole spec, or selected endpoints, folders or tags.',
      inputSchema: {
        scopeType: z
          .enum(['ALL', 'SELECTED_ENDPOINTS', 'SELECTED_FOLDERS', 'SELECTED_TAGS'])
          .optional()
          .describe('What to export (default: ALL)'),
        selectedEndpointIds: z.array(z.coerce.number()).optional().describe('Endpoint IDs to export (when scopeType is SELECTED_ENDPOINTS)'),
        selectedFolderIds: z.array(z.coerce.number()).optional().describe('Folder IDs to export (when scopeType is SELECTED_FOLDERS)'),
        selectedTags: z.array(z.string()).optional().describe('Tags to export (when scopeType is SELECTED_TAGS)'),
        excludedByTags: z.array(z.string()).optional().describe('Leave out endpoints with any of these tags'),
        oasVersion: z.enum(['3.0', '3.1', '2.0']).optional().describe('OpenAPI version (default: 3.1)'),
        exportFormat: z.enum(['JSON', 'YAML']).optional().describe('Output format (default: JSON)'),
        addFoldersToTags: z.boolean().optional().describe('Add each endpoint\'s folder as a tag (default: false)'),
        includeApidogExtensionProperties: z
          .boolean()
          .optional()
          .describe('Include Apidog\'s x-apidog-* fields, such as x-apidog-folder (default: false)'),
        environmentIds: z.array(z.coerce.number()).optional().describe('Environments whose base URLs become the spec\'s servers'),
        branchId: z.coerce.number().optional().describe('Branch to export (default: APIDOG_BRANCH_ID if set, otherwise the main branch)'),
        moduleId: z.coerce.number().optional().describe('Module to export (default: the default module)'),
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
            excludedByTags: args.excludedByTags,
          },
          options: definedOnly({
            addFoldersToTags: args.addFoldersToTags,
            includeApidogExtensionProperties: args.includeApidogExtensionProperties,
          }),
          oasVersion: args.oasVersion ?? '3.1',
          exportFormat: args.exportFormat ?? 'JSON',
          environmentIds: args.environmentIds,
          branchId: args.branchId ?? client.branch,
          moduleId: args.moduleId,
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'import_endpoint',
    {
      description:
        'Create or update one endpoint without writing a full spec: it is wrapped in a small OpenAPI 3.1 document and ' +
        'imported. Use folder to put it in a folder path.',
      inputSchema: {
        method: z.enum(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']).describe('HTTP method'),
        path: z.string().describe('Endpoint path (e.g., /users/{id})'),
        summary: z.string().optional().describe('Short summary'),
        description: z.string().optional().describe('Detailed description'),
        folder: z
          .string()
          .optional()
          .describe(
            'Folder path for the endpoint, e.g. "Users/Admin" (Apidog\'s x-apidog-folder). Each "/" starts a new ' +
              'level, so folder names cannot contain "/". Missing folders are created. Used instead of tags.'
          ),
        tags: z.array(z.string()).optional().describe('Tags. Without folder, Apidog puts the endpoint in a sub-folder named after the first tag.'),
        parameters: z.array(z.record(z.string(), z.unknown())).optional().describe('OpenAPI parameter objects'),
        requestBody: z.record(z.string(), z.unknown()).optional().describe('OpenAPI requestBody object'),
        responses: z.record(z.string(), z.unknown()).optional().describe('OpenAPI responses object (defaults to {"200": {"description": "OK"}})'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where the endpoint will be placed'),
        targetBranchId,
        moduleId,
        overwriteBehavior: overwriteBehavior.describe('How to handle an existing endpoint with the same path and method (default: OVERWRITE_EXISTING)'),
        updateFolderOfChangedEndpoint: updateFolderOfChangedEndpoint.describe(
          'Move the endpoint if it already exists in another folder (default: true when folder is given, otherwise false)'
        ),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const operation: Record<string, unknown> = {};
        if (args.summary) operation.summary = args.summary;
        if (args.description) operation.description = args.description;
        if (args.folder) operation['x-apidog-folder'] = args.folder;
        if (args.tags) operation.tags = args.tags;
        if (args.parameters) operation.parameters = args.parameters;
        if (args.requestBody) operation.requestBody = args.requestBody;
        operation.responses = args.responses ?? { '200': { description: 'OK' } };

        const result = await api.importOpenApi(client, {
          input: wrapInSpec({ paths: { [args.path]: { [args.method]: operation } } }),
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            targetBranchId: args.targetBranchId ?? client.branch,
            moduleId: args.moduleId,
            endpointOverwriteBehavior: args.overwriteBehavior ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior: 'KEEP_EXISTING',
            updateFolderOfChangedEndpoint: args.updateFolderOfChangedEndpoint ?? (args.folder ? true : undefined),
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'import_schema',
    {
      description: 'Create or update one data model (schema) without writing a full spec: it is wrapped in a small OpenAPI document and imported.',
      inputSchema: {
        name: z.string().describe('Schema name (e.g., UserResponse)'),
        schema: z.record(z.string(), z.unknown()).describe('JSON Schema definition object'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where the schema will be placed'),
        targetBranchId,
        moduleId,
        overwriteBehavior: overwriteBehavior.describe('How to handle an existing schema with the same name (default: OVERWRITE_EXISTING)'),
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const result = await api.importOpenApi(client, {
          input: wrapInSpec({ components: { schemas: { [args.name]: args.schema } } }),
          options: {
            targetSchemaFolderId: args.targetSchemaFolderId,
            targetBranchId: args.targetBranchId ?? client.branch,
            moduleId: args.moduleId,
            endpointOverwriteBehavior: 'KEEP_EXISTING',
            schemaOverwriteBehavior: args.overwriteBehavior ?? 'OVERWRITE_EXISTING',
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'import_endpoints_from_url',
    {
      description: 'Import an OpenAPI/Swagger spec from a URL into the project.',
      inputSchema: {
        url: z.string().describe('URL of an OpenAPI/Swagger file (JSON or YAML)'),
        username: z.string().optional().describe('Basic auth username, if the URL needs one'),
        password: z.string().optional().describe('Basic auth password, if the URL needs one'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where imported endpoints will be placed'),
        targetSchemaFolderId: z.coerce.number().optional().describe('Folder ID where imported schemas will be placed'),
        targetBranchId,
        moduleId,
        endpointOverwriteBehavior: overwriteBehavior.describe('How to handle existing endpoints (default: OVERWRITE_EXISTING)'),
        schemaOverwriteBehavior: overwriteBehavior.describe('How to handle existing schemas (default: OVERWRITE_EXISTING)'),
        updateFolderOfChangedEndpoint,
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const input: { url: string; basicAuth?: { username: string; password: string } } = { url: args.url };
        if (args.username && args.password) {
          input.basicAuth = { username: args.username, password: args.password };
        }

        const result = await api.importOpenApi(client, {
          input,
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            targetSchemaFolderId: args.targetSchemaFolderId,
            targetBranchId: args.targetBranchId ?? client.branch,
            moduleId: args.moduleId,
            endpointOverwriteBehavior: args.endpointOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            schemaOverwriteBehavior: args.schemaOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            updateFolderOfChangedEndpoint: args.updateFolderOfChangedEndpoint,
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'import_postman_collection',
    {
      description: 'Import a Postman Collection (v2) into the project: its requests become endpoints, and saved examples become endpoint cases.',
      inputSchema: {
        collection: z.string().describe('The Postman Collection v2 JSON, as a string'),
        targetEndpointFolderId: z.coerce.number().optional().describe('Folder ID where imported endpoints will be placed'),
        targetBranchId,
        moduleId,
        endpointOverwriteBehavior: overwriteBehavior.describe('How to handle existing endpoints (default: OVERWRITE_EXISTING)'),
        endpointCaseOverwriteBehavior: z
          .enum(['OVERWRITE_EXISTING', 'KEEP_EXISTING', 'CREATE_NEW'])
          .optional()
          .describe('How to handle existing endpoint cases (default: OVERWRITE_EXISTING)'),
        updateFolderOfChangedEndpoint,
      },
      annotations: DESTRUCTIVE,
    },
    async (args) => {
      try {
        const result = await api.importPostmanCollection(client, {
          input: args.collection,
          options: {
            targetEndpointFolderId: args.targetEndpointFolderId,
            targetBranchId: args.targetBranchId ?? client.branch,
            moduleId: args.moduleId,
            endpointOverwriteBehavior: args.endpointOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            endpointCaseOverwriteBehavior: args.endpointCaseOverwriteBehavior ?? 'OVERWRITE_EXISTING',
            updateFolderOfChangedEndpoint: args.updateFolderOfChangedEndpoint,
          },
        });
        return toolResult(result);
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
