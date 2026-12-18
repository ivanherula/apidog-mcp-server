import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';

type TextResult = { content: [{ type: 'text'; text: string }]; isError?: true };

/** A successful call. Text (e.g. a YAML export) is passed through as it is; anything else becomes JSON. */
export function toolResult(data: unknown): TextResult {
  if (data === undefined) {
    return { content: [{ type: 'text', text: 'Done. Apidog sent no content back.' }] };
  }
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: 'text', text }] };
}

/** A failed call. isError tells the MCP client (and the model) that the call did not work. */
export function toolError(err: unknown): TextResult {
  const message = err instanceof Error ? err.message : String(err);
  return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
}

/** Only reads from Apidog. */
export const READ_ONLY: ToolAnnotations = { readOnlyHint: true, openWorldHint: true };

/** Adds something new to the project and changes nothing that is already there. */
export const ADDITIVE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

/** Can overwrite or delete what is already in the project. */
export const DESTRUCTIVE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };
