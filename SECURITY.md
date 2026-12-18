# Security

## Supported versions

Only the latest version on npm gets fixes. Update with `npx -y @ivanherula/apidog-mcp-server@latest`.

## Reporting a vulnerability

Please don't open a public issue. Report it privately instead:

- on GitHub: **Security → Report a vulnerability** in this repository, or
- by email: contact@ivanherula.com

Include what you found, how to reproduce it, and which version you used. I'll reply as soon as I can.

## How the server handles your token

- It reads `APIDOG_ACCESS_TOKEN` from the environment and sends it only to `APIDOG_BASE_URL`, as a Bearer token.
- It doesn't write the token, or anything else, to disk, and it sends no telemetry.
- Error messages never include the token.

An Apidog access token can do everything your Apidog account can. If one leaks, revoke it in Apidog under
**Account Settings → API Access Token**.
