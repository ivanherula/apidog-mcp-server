# Apidog MCP server

[![npm](https://img.shields.io/npm/v/@ivanherula/apidog-mcp-server)](https://www.npmjs.com/package/@ivanherula/apidog-mcp-server)
[![CI](https://github.com/ivanherula/apidog-mcp-server/actions/workflows/ci.yml/badge.svg)](https://github.com/ivanherula/apidog-mcp-server/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server that lets Claude Code, or any MCP client, work with your
[Apidog](https://apidog.com) project: read API specs, design test cases, scenarios, suites and test data, and import
or export OpenAPI and Postman.

This is a community project: it is not made by or affiliated with Apidog. It is listed in the
[official MCP Registry](https://registry.modelcontextprotocol.io) as `io.github.ivanherula/apidog-mcp-server`.

## Quick start

1. In Apidog, create an access token: avatar → **Account Settings → API Access Token**. Copy your project ID from
   the project settings.
2. Add the server to Claude Code:

   ```bash
   claude mcp add apidog -e APIDOG_ACCESS_TOKEN=your-token -e APIDOG_PROJECT_ID=your-project-id \
     -- npx -y @ivanherula/apidog-mcp-server@latest
   ```

   Or add it to any MCP client's config:

   ```json
   {
     "mcpServers": {
       "apidog": {
         "command": "npx",
         "args": ["-y", "@ivanherula/apidog-mcp-server@latest"],
         "env": {
           "APIDOG_ACCESS_TOKEN": "your-token",
           "APIDOG_PROJECT_ID": "your-project-id"
         }
       }
     }
   }
   ```

Requires Node.js 22 or newer.

## Settings

| Variable | Required | Default | Description |
|---|---|---|---|
| `APIDOG_ACCESS_TOKEN` | Yes | | Apidog API access token |
| `APIDOG_PROJECT_ID` | Yes | | Apidog project ID |
| `APIDOG_BRANCH_ID` | No | | Branch ID, for projects with branches. Imports and exports use it too, unless a tool call names another branch. |
| `APIDOG_BASE_URL` | No | `https://api.apidog.com/api/v1` | For Apidog's EU region use `https://api.eu.apidog.com/api/v1` |
| `APIDOG_API_VERSION` | No | `2024-03-28` | `X-Apidog-Api-Version` header for the public import and export API |
| `APIDOG_TIMEOUT_MS` | No | `60000` | How long to wait for Apidog before a call fails, in milliseconds |

## Tools (44)

Each tool tells your MCP client whether it only reads, adds something new, or can change or delete what is already
in the project (update, delete and import tools), so the client can ask you before risky calls.

### Spec (6)
- `list_environments` — List all environments (DEV, TEST, PROD, etc.) with their base URLs
- `list_endpoints` — List the endpoint tree with IDs, names, folders and module IDs. Filter by `moduleId`, or `search` by name or path.
- `get_endpoint` — Get one endpoint's full definition, including the response IDs that `create_test_case` needs
- `get_endpoint_statistics` — Get endpoint test coverage statistics
- `list_test_case_categories` — List all test case categories
- `list_test_case_tags` — List all test case tags

### Project structure (6)
- `list_modules` — List the project's modules
- `list_branches` — List the project's branches, to find an ID for `APIDOG_BRANCH_ID` or `targetBranchId`
- `list_schemas` — List the data models (schemas), optionally with their JSON Schema
- `list_folders` — List the folder tree of endpoints or of schemas
- `create_folder` — Create an endpoint folder or a schema folder
- `delete_folder` — Delete an endpoint or schema folder, with everything inside it

### Test cases (6)
- `list_test_cases` — List test cases, filtered by endpoint ID, with pagination
- `get_test_case` — Get full details of a single test case
- `create_test_case` — Create a test case for an endpoint. Needs `apiDetailId` from `list_endpoints`, `responseId` from `get_endpoint` and `categoryId` from `list_test_case_categories`.
- `bulk_create_test_cases` — Create several test cases in one call, and see which were created and which failed
- `update_test_case` — Update a test case: only the fields you give change
- `delete_test_case` — Delete a test case

### Test scenarios (7)
- `list_test_scenarios` — List all test scenarios
- `get_test_scenario_steps` — Get the steps of a scenario
- `create_test_scenario` — Create a test scenario
- `update_test_scenario_steps` — Replace the steps of a scenario
- `delete_test_scenario` — Delete a scenario
- `create_scenario_folder` — Create a scenario folder
- `delete_scenario_folder` — Delete a scenario folder

### Test suites (7)
- `list_test_suites` — List all test suites
- `get_test_suite` — Get suite details, including scenario IDs and environment
- `create_test_suite` — Create a test suite
- `update_test_suite` — Update a test suite
- `delete_test_suite` — Delete a test suite
- `create_suite_folder` — Create a suite folder
- `delete_suite_folder` — Delete a suite folder

### Test data (5)
- `list_test_data` — List test data sets
- `get_test_data` — Get a test data set with all rows
- `create_test_data` — Create a parameterized test data set (CSV format)
- `update_test_data` — Update a test data set
- `delete_test_data` — Delete a test data set

### Import and export (6)
- `import_openapi` — Import a full OpenAPI/Swagger spec (JSON or YAML string): Swagger 2.0, OpenAPI 3.0 and 3.1. Choose target folders, branch, module and how existing endpoints and schemas are handled.
- `import_endpoint` — Create or update one endpoint without writing a full spec. `folder: "Users/Admin"` puts it in a folder path.
- `import_schema` — Create or update one data model (schema)
- `import_endpoints_from_url` — Import an OpenAPI/Swagger spec from a URL, with optional basic auth
- `import_postman_collection` — Import a Postman Collection (v2)
- `export_openapi` — Export the spec as OpenAPI 3.0, 3.1 or Swagger 2.0 (JSON or YAML): everything, or selected endpoints, folders or tags

> **Folders on import:** `x-apidog-folder` (the `folder` option of `import_endpoint`) places an endpoint in a folder
> path and creates the folders that are missing. Each `/` starts a new level, so folder names can't contain `/`.
> Without it, Apidog uses the endpoint's first tag as a sub-folder inside `targetEndpointFolderId`. Leave out both to
> put endpoints directly in the target folder.

### Runners (1)
- `list_runners` — List self-hosted test runners

## How it talks to Apidog

- The import and export tools use Apidog's [documented public API](https://openapi.apidog.io/import-export-1328063f0)
  (`/v1`, next to the web app's `/api/v1`).
- The other tools use the API behind Apidog's web app. It is not documented, so Apidog can change it without notice.
  If a tool stops working, please [open an issue](https://github.com/ivanherula/apidog-mcp-server/issues).
- The server talks only to `APIDOG_BASE_URL`. It sends no telemetry and stores nothing on disk.

To run test scenarios and suites or read test reports, use the official [Apidog CLI](https://www.npmjs.com/package/apidog-cli),
for example `apidog run --access-token $APIDOG_ACCESS_TOKEN -t <scenarioId> -e <environmentId>`.

## Security

Your Apidog access token can do everything your Apidog account can. Keep it in your MCP client's environment
settings, never in a repository, and revoke it in Apidog if it leaks. To report a vulnerability, see
[SECURITY.md](SECURITY.md).

## Development

```bash
npm ci
npm test           # unit tests against a fake Apidog, no account needed
npm run typecheck  # types, including the tests
npm run build      # compile to build/
```

Releases: creating a GitHub release makes GitHub Actions stage that version on npm, with
[provenance](https://docs.npmjs.com/generating-provenance-statements) that links it to the commit it was built from.
It goes public only after the maintainer approves it on npmjs.com with 2FA
([staged publishing](https://docs.npmjs.com/cli/commands/npm-stage)). No npm token is stored anywhere.
Once the version is public, another workflow lists it in the MCP Registry (`server.json`), signing in with GitHub.
See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
