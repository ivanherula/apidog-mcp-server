import { describe, expect, it } from 'vitest';
import { configFromEnv } from '../src/config.js';

const required = { APIDOG_ACCESS_TOKEN: 'test-token', APIDOG_PROJECT_ID: '1001' };

describe('configFromEnv', () => {
  it('uses the defaults for everything optional', () => {
    expect(configFromEnv(required)).toEqual({
      accessToken: 'test-token',
      projectId: '1001',
      branchId: undefined,
      baseUrl: 'https://api.apidog.com/api/v1',
      apiVersion: '2024-03-28',
      timeoutMs: 60_000,
    });
  });

  it('reads the optional settings', () => {
    const config = configFromEnv({
      ...required,
      APIDOG_BRANCH_ID: '3001',
      APIDOG_BASE_URL: 'https://api.eu.apidog.com/api/v1',
      APIDOG_API_VERSION: '2030-01-01',
      APIDOG_TIMEOUT_MS: '5000',
    });
    expect(config).toMatchObject({
      branchId: '3001',
      baseUrl: 'https://api.eu.apidog.com/api/v1',
      apiVersion: '2030-01-01',
      timeoutMs: 5_000,
    });
  });

  it('requires the token and the project', () => {
    expect(() => configFromEnv({ APIDOG_PROJECT_ID: '1001' })).toThrow('APIDOG_ACCESS_TOKEN');
    expect(() => configFromEnv({ APIDOG_ACCESS_TOKEN: 'test-token' })).toThrow('APIDOG_PROJECT_ID');
  });

  it('rejects a timeout that is not a positive number', () => {
    expect(() => configFromEnv({ ...required, APIDOG_TIMEOUT_MS: 'soon' })).toThrow('APIDOG_TIMEOUT_MS');
    expect(() => configFromEnv({ ...required, APIDOG_TIMEOUT_MS: '0' })).toThrow('APIDOG_TIMEOUT_MS');
  });
});
