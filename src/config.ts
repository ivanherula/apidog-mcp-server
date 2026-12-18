import type { Config } from './types.js';

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} environment variable is required`);
  return value;
}

/** Reads the server settings from environment variables; throws a readable error for a missing or bad one. */
export function configFromEnv(env: Env): Config {
  const timeout = env['APIDOG_TIMEOUT_MS'];
  const timeoutMs = timeout === undefined || timeout === '' ? 60_000 : Number(timeout);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`APIDOG_TIMEOUT_MS must be a positive number of milliseconds, got "${timeout}"`);
  }

  return {
    accessToken: required(env, 'APIDOG_ACCESS_TOKEN'),
    projectId: required(env, 'APIDOG_PROJECT_ID'),
    branchId: env['APIDOG_BRANCH_ID'] || undefined,
    baseUrl: env['APIDOG_BASE_URL'] || 'https://api.apidog.com/api/v1',
    apiVersion: env['APIDOG_API_VERSION'] || '2024-03-28',
    timeoutMs,
  };
}
