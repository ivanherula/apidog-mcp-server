import { describe, expect, it } from 'vitest';
import { connect } from './helpers/connect.js';
import { json } from './helpers/fake-apidog.js';

describe('project tools', () => {
  it('list_modules returns each module’s id, name and type', async () => {
    const { apidog, call } = await connect();
    apidog.on(() => json({ success: true, data: [{ id: 11, key: 'module.11', name: 'Default module', type: 'DEFAULT', description: '', variables: [] }] }));
    expect(await call('list_modules')).toEqual([{ id: 11, name: 'Default module', type: 'DEFAULT', description: '' }]);
    expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/modules');
  });

  it('list_branches returns the branches, so APIDOG_BRANCH_ID can be looked up', async () => {
    const { apidog, call } = await connect();
    apidog.on(() =>
      json({ success: true, data: [{ id: 3001, name: 'main', isMain: true, isProtected: false, isArchived: false, type: 'SPRINT', adminUserIds: [] }] })
    );
    expect(await call('list_branches')).toEqual([{ id: 3001, name: 'main', isMain: true, isProtected: false, isArchived: false, type: 'SPRINT' }]);
    expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/sprint-branches');
  });

  describe('list_schemas', () => {
    const schemas = [
      { id: 7001, name: 'User', displayName: '', folderId: 0, description: 'A user', jsonSchema: { type: 'object' }, creatorId: 1 },
      { id: 7002, name: 'Order', displayName: 'Order', folderId: 4001, description: '', jsonSchema: { type: 'object' }, creatorId: 1 },
    ];

    it('lists schemas without their JSON Schema by default', async () => {
      const { apidog, call } = await connect();
      apidog.on(() => json({ success: true, data: schemas }));
      expect(await call('list_schemas')).toEqual([
        { id: 7001, name: 'User', displayName: '', folderId: 0, description: 'A user' },
        { id: 7002, name: 'Order', displayName: 'Order', folderId: 4001, description: '' },
      ]);
      expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/data-schemas');
    });

    it('can include the JSON Schema and filter by name', async () => {
      const { apidog, call } = await connect();
      apidog.on(() => json({ success: true, data: schemas }));
      expect(await call('list_schemas', { search: 'ORD', includeJsonSchema: true })).toEqual([
        { id: 7002, name: 'Order', displayName: 'Order', folderId: 4001, description: '', jsonSchema: { type: 'object' } },
      ]);
    });
  });

  describe('folders', () => {
    it('list_folders builds the tree from parentId and leaves out Apidog\'s Root', async () => {
      const { apidog, call } = await connect();
      // Apidog answers with a flat list: each folder points to its parent, and a "Root" entry that nothing uses.
      apidog.on(() =>
        json({
          success: true,
          data: [
            { id: 4000, name: 'Root', type: 'root', parentId: 0, preProcessors: [], children: [] },
            { id: 4001, name: 'Users', type: 'http', parentId: 0, children: [] },
            { id: 4002, name: 'Admin', type: 'http', parentId: 4001, children: [] },
            { id: 4003, name: 'Orders', type: 'http', parentId: 0, children: [] },
          ],
        })
      );
      expect(await call('list_folders', { type: 'endpoint' })).toEqual([
        { id: 4001, name: 'Users', parentId: 0, children: [{ id: 4002, name: 'Admin', parentId: 4001, children: [] }] },
        { id: 4003, name: 'Orders', parentId: 0, children: [] },
      ]);
      expect(apidog.last().url.pathname).toBe('/api/v1/projects/1001/api-detail-folders');
    });

    it('list_folders also reads folders that come nested', async () => {
      const { apidog, call } = await connect();
      apidog.on(() => json({ success: true, data: [{ id: 5001, name: 'Models', parentId: 0, children: [{ id: 5002, name: 'Payments', parentId: 5001, children: [] }] }] }));
      expect(await call('list_folders', { type: 'schema' })).toEqual([
        { id: 5001, name: 'Models', parentId: 0, children: [{ id: 5002, name: 'Payments', parentId: 5001, children: [] }] },
      ]);
    });

    it('list_folders shows the schema folders', async () => {
      const { apidog, call } = await connect();
      apidog.on(() => json({ success: true, data: [{ id: 5001, name: 'Models', type: 'schema', parentId: 0, children: [] }] }));
      expect(await call('list_folders', { type: 'schema' })).toEqual([{ id: 5001, name: 'Models', parentId: 0, children: [] }]);
      expect(apidog.last().url.pathname).toBe('/api/v1/api-schema-folders');
    });

    it('create_folder creates an endpoint folder at the top level by default', async () => {
      const { apidog, call } = await connect();
      apidog.on(() => json({ success: true, data: { id: 4002, name: 'Orders', parentId: 0 } }));
      expect(await call('create_folder', { type: 'endpoint', name: 'Orders' })).toEqual({ id: 4002, name: 'Orders', parentId: 0 });
      expect(apidog.last().method).toBe('POST');
      expect(apidog.last().url.pathname).toBe('/api/v1/api-detail-folders');
      expect(apidog.last().body).toEqual({ name: 'Orders', parentId: 0 });
    });

    it('create_folder creates a schema folder inside another one, in a given module', async () => {
      const { apidog, call } = await connect();
      await call('create_folder', { type: 'schema', name: 'Payments', parentId: 5001, moduleId: 12 });
      expect(apidog.last().url.pathname).toBe('/api/v1/api-schema-folders');
      expect(apidog.last().body).toEqual({ name: 'Payments', parentId: 5001, moduleId: 12 });
    });

    it('delete_folder deletes an endpoint or schema folder', async () => {
      const { apidog, call } = await connect();
      await call('delete_folder', { type: 'endpoint', folderId: 4002 });
      expect(`${apidog.last().method} ${apidog.last().url.pathname}`).toBe('DELETE /api/v1/api-detail-folders/4002');
      await call('delete_folder', { type: 'schema', folderId: 5001 });
      expect(`${apidog.last().method} ${apidog.last().url.pathname}`).toBe('DELETE /api/v1/api-schema-folders/5001');
    });
  });
});
