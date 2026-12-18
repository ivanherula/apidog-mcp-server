import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';

type TextResult = { content: [{ type: 'text'; text: string }]; isError?: true };

export function toolResult(data: unknown): TextResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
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
