# Changelog

All notable changes to `@ivanherula/apidog-mcp-server`. Versions follow [Semantic Versioning](https://semver.org).

## 0.2.1

### Added
- Listed in the [official MCP Registry](https://registry.modelcontextprotocol.io) as
  `io.github.ivanherula/apidog-mcp-server` (`server.json`, and `mcpName` in package.json). Each release is listed
  there once its npm version is public.
- The README says that this is a community project, not affiliated with Apidog.

## 0.2.0

### Added
- `get_endpoint`: one endpoint with its responses, including the `responseId` that `create_test_case` needs.
- `import_postman_collection`: import a Postman Collection (v2) through Apidog's public API.
- `list_modules`, `list_branches`, `list_schemas`, `list_folders`, `create_folder` and `delete_folder`: the project's
  modules, branches, schemas, and endpoint and schema folders.
- `import_endpoint` takes a `folder` path such as `Users/Admin` (Apidog's `x-apidog-folder`).
- Import tools take `targetBranchId`, `moduleId` and `updateFolderOfChangedEndpoint`; `import_openapi` also takes
  `prependBasePath`.
- `export_openapi` takes `excludedByTags`, `addFoldersToTags`, `includeApidogExtensionProperties`, `environmentIds`,
  `branchId` and `moduleId`.
- Every tool tells the MCP client whether it only reads, adds, or can change or delete data.
- `APIDOG_TIMEOUT_MS` setting (default 60 seconds).
- Tests against a fake Apidog, CI on Node.js 22, 24 and 26, and npm releases with provenance that a maintainer
  approves with 2FA (staged publishing). Every tool was also
  checked end to end against a live Apidog demo project.

### Changed
- Imports and exports use `APIDOG_BRANCH_ID` unless a call names another branch.
- IDs are also accepted as strings (`"2001"`).
- `list_endpoints` search matches paths as well as names, and reads are retried once after a network error.
- Error messages show Apidog's own message and are shortened when very long. They name the Apidog host when it
  can't be reached, and warn when a change that timed out may still have been applied.
- Requires Node.js 22 or newer (Node.js 18 and 20 no longer get security updates).
- `create_test_case` requires `categoryId`. The test case tools no longer offer `priority`, `status`, `precondition`,
  `steps`, `expectedResult` and `description`: Apidog does not store them on a test case.

### Security
- zod 4 (zod 3 can exhaust memory on oversized input) and updated dependencies of the MCP SDK (express, hono,
  cross-spawn and others). `npm audit` reports no known vulnerabilities.

### Fixed
- `create_test_case` and `bulk_create_test_cases` failed with "Invalid Parameter", because Apidog needs a
  `categoryId`. `bulk_create_test_cases` now creates each test case on its own (Apidog's bulk call rejected every
  request) and reports the ones that failed.
- `export_openapi` ignored `oasVersion` and `exportFormat` and always returned OpenAPI 3.0.1 as JSON. Imports and
  exports now use Apidog's documented public address (`/v1`).
- Failed calls are now reported to the MCP client as errors. Before, an Apidog error looked like a normal answer.
- Requests time out instead of waiting forever when Apidog does not answer.
- The server reports its real version instead of 0.1.0.
- A YAML export comes back as YAML text, and a call that Apidog answers with no content no longer returns an
  invalid result.

## 0.1.2 (2026-03-27)

### Added
- `import_openapi`, `import_endpoint`, `import_schema`, `import_endpoints_from_url` and `export_openapi`, using
  Apidog's public import and export API.

## 0.1.1 (2026-03-19)

### Fixed
- More reliable requests and clearer error messages.

## 0.1.0 (2026-03-19)

- First release: 31 tools for environments, endpoints, test cases, test scenarios, test suites, test data and runners.
