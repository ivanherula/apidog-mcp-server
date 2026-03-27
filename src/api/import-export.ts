import type { ApidogClient } from '../client.js';
import type { ImportOpenApiBody, ImportResult, ExportOpenApiBody } from '../types.js';

export function importOpenApi(
  client: ApidogClient,
  body: ImportOpenApiBody
): Promise<ImportResult> {
  return client.requestWithApiVersion<ImportResult>(
    'POST',
    `/projects/${client.project}/import-openapi`,
    body
  );
}

export function exportOpenApi(
  client: ApidogClient,
  body: ExportOpenApiBody
): Promise<unknown> {
  return client.requestWithApiVersion<unknown>(
    'POST',
    `/projects/${client.project}/export-openapi`,
    body
  );
}
