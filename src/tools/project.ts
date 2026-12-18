import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ApidogClient } from '../client.js';
import * as api from '../api/project.js';
import { toolResult, toolError, READ_ONLY, ADDITIVE, DESTRUCTIVE } from '../results.js';

type Row = Record<string, unknown>;

/** Keeps only the given fields, so answers stay small. */
function pick(row: Row, fields: string[]): Row {
  return Object.fromEntries(fields.filter((f) => f in row).map((f) => [f, row[f]]));
}

interface FolderNode {
  id: unknown;
  name: unknown;
  parentId: unknown;
  children: FolderNode[];
}

/**
 * Apidog answers with a flat list in which each folder points to its parent (and a "Root" entry that nothing
 * points to; top-level folders have parentId 0). Nested children are read too. The result is a real tree.
 */
function folderTree(rows: Row[]): FolderNode[] {
  const all = new Map<unknown, Row>();
  const collect = (list: Row[]) => {
    for (const row of list) {
      if (row['type'] !== 'root') all.set(row['id'], row);
      if (Array.isArray(row['children'])) collect(row['children'] as Row[]);
    }
  };
  collect(rows);

  const nodes = new Map<unknown, FolderNode>();
  for (const [id, row] of all) nodes.set(id, { id, name: row['name'], parentId: row['parentId'], children: [] });

  const top: FolderNode[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.parentId);
    if (parent && parent !== node) parent.children.push(node);
    else top.push(node);
  }
  return top;
}

const folderType = z
  .enum(['endpoint', 'schema'])
  .describe('endpoint: folders of the endpoint tree. schema: folders of the data models (schemas).');

export function registerProjectTools(server: McpServer, client: ApidogClient): void {
  server.registerTool(
    'list_modules',
    {
      description: 'List the project’s modules (id, name, type). Imports, exports and folders can target a module by ID.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const modules = (await api.listModules(client)) as Row[];
        return toolResult(modules.map((m) => pick(m, ['id', 'name', 'type', 'description'])));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_branches',
    {
      description: 'List the project’s branches (id, name, main or not). A branch ID can go in APIDOG_BRANCH_ID or in targetBranchId.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const branches = (await api.listBranches(client)) as Row[];
        return toolResult(branches.map((b) => pick(b, ['id', 'name', 'isMain', 'isProtected', 'isArchived', 'type'])));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_schemas',
    {
      description:
        'List the data models (schemas): id, name, folder and description. Set includeJsonSchema to also get each ' +
        'JSON Schema. To create or update a schema use import_schema.',
      inputSchema: {
        search: z.string().optional().describe('Only schemas whose name contains this text (case-insensitive)'),
        includeJsonSchema: z.boolean().optional().describe('Include each schema’s JSON Schema (default: false; can be large)'),
      },
      annotations: READ_ONLY,
    },
    async ({ search, includeJsonSchema }) => {
      try {
        let schemas = (await api.listSchemas(client)) as Row[];
        if (search) {
          const lower = search.toLowerCase();
          schemas = schemas.filter((s) => String(s['name'] ?? '').toLowerCase().includes(lower));
        }
        const fields = ['id', 'name', 'displayName', 'folderId', 'description', ...(includeJsonSchema ? ['jsonSchema'] : [])];
        return toolResult(schemas.map((s) => pick(s, fields)));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'list_folders',
    {
      description:
        'List the folder tree of endpoints or of schemas (id, name, parentId, children). Folder IDs go in ' +
        'targetEndpointFolderId or targetSchemaFolderId when importing. Scenario and suite folders are in ' +
        'list_test_scenarios and list_test_suites.',
      inputSchema: { type: folderType },
      annotations: READ_ONLY,
    },
    async ({ type }) => {
      try {
        return toolResult(folderTree((await api.listFolders(client, type)) as Row[]));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'create_folder',
    {
      description: 'Create an endpoint folder or a schema folder, at the top level or inside another folder.',
      inputSchema: {
        type: folderType,
        name: z.string().describe('Folder name'),
        parentId: z.coerce.number().default(0).describe('ID of the parent folder, from list_folders (0 for the top level)'),
        moduleId: z.coerce.number().optional().describe('Module to create it in (default: the default module), from list_modules'),
      },
      annotations: ADDITIVE,
    },
    async ({ type, name, parentId, moduleId }) => {
      try {
        return toolResult(await api.createFolder(client, type, { name, parentId, ...(moduleId !== undefined ? { moduleId } : {}) }));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_folder',
    {
      description:
        'Delete an endpoint folder or a schema folder. Everything inside goes with it: sub-folders, and the ' +
        'endpoints or schemas in them.',
      inputSchema: {
        type: folderType,
        folderId: z.coerce.number().describe('Folder ID, from list_folders'),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ type, folderId }) => {
      try {
        await api.deleteFolder(client, type, folderId);
        return toolResult({ success: true, message: `${type === 'endpoint' ? 'Endpoint' : 'Schema'} folder ${folderId} deleted` });
      } catch (err) {
        return toolError(err);
      }
    }
  );
}
