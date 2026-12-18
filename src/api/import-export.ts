import type { ApidogClient } from '../client.js';
import type { ExportOpenApiBody, ImportOpenApiBody, ImportPostmanCollectionBody, ImportResult } from '../types.js';

export function importOpenApi(client: ApidogClient, body: ImportOpenApiBody): Promise<ImportResult> {
  return client.publicRequest<ImportResult>('POST', `/projects/${client.project}/import-openapi`, body);
}

export function importPostmanCollection(client: ApidogClient, body: ImportPostmanCollectionBody): Promise<ImportResult> {
  return client.publicRequest<ImportResult>('POST', `/projects/${client.project}/import-postman-collection`, body);
}

/** Returns the OpenAPI document: an object for JSON, a string for YAML. */
export function exportOpenApi(client: ApidogClient, body: ExportOpenApiBody): Promise<unknown> {
  return client.publicRequest<unknown>('POST', `/projects/${client.project}/export-openapi`, body);
}
