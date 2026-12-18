#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { configFromEnv } from './config.js';
import { createServer } from './server.js';
import type { Config } from './types.js';

let config: Config;
try {
  config = configFromEnv(process.env);
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const server = createServer(config);
const transport = new StdioServerTransport();
await server.connect(transport);
