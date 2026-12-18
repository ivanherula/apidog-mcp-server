import type { ApidogClient } from '../client.js';

// These calls use the API behind Apidog's web app (see README: How it talks to Apidog).

export type FolderType = 'endpoint' | 'schema';

export function listModules(client: ApidogClient): Promise<unknown[]> {
  return client.get<unknown[]>(`/projects/${client.project}/modules`);
}

export function listBranches(client: ApidogClient): Promise<unknown[]> {
  return client.get<unknown[]>(`/projects/${client.project}/sprint-branches`);
}

export function listSchemas(client: ApidogClient): Promise<unknown[]> {
  return client.get<unknown[]>(`/projects/${client.project}/data-schemas`);
}

export function listFolders(client: ApidogClient, type: FolderType): Promise<unknown[]> {
  return type === 'endpoint'
    ? client.get<unknown[]>(`/projects/${client.project}/api-detail-folders`)
    : client.get<unknown[]>('/api-schema-folders');
}

export function createFolder(
  client: ApidogClient,
  type: FolderType,
  body: { name: string; parentId: number; moduleId?: number }
): Promise<unknown> {
  return client.post<unknown>(type === 'endpoint' ? '/api-detail-folders' : '/api-schema-folders', body);
}

export function deleteFolder(client: ApidogClient, type: FolderType, folderId: number): Promise<unknown> {
  return client.delete<unknown>(`${type === 'endpoint' ? '/api-detail-folders' : '/api-schema-folders'}/${folderId}`);
}
