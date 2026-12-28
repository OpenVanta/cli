<p align="center">
  <img src="https://cdn.prod.website-files.com/64009032676f24f376f002fc/6400ac82429afb0f7b31fa6c_vanta-logo.svg" alt="Vanta" width="180" />
</p>

<h1 align="center">Vanta CLI</h1>

<p align="center">
  Manage your compliance program from the terminal—list controls, review tests,<br />
  upload evidence, and more—using the same Vanta API that powers your account.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#authenticate">Authenticate</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#development">Development</a>
</p>

---

## Install

**macOS and Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/OpenVanta/cli/main/scripts/install.sh | bash
```

Optional flags:

```bash
# Install a specific version
curl -fsSL https://raw.githubusercontent.com/OpenVanta/cli/main/scripts/install.sh | bash -s -- --version v0.2.0

# Install to a custom directory
curl -fsSL https://raw.githubusercontent.com/OpenVanta/cli/main/scripts/install.sh | bash -s -- --install-dir ~/.local/bin
```

Confirm the install:

```bash
vanta version
```

Standalone binaries are published for Linux, macOS, and Windows. macOS builds are signed and notarized.

## Authenticate

```bash
vanta login
```

In a terminal, `vanta login` defaults to signing in with your Vanta account in the browser (beta). To use an API client ID and secret, create an OAuth client in the [Vanta developer portal](https://app.vanta.com/settings/developer-console) and choose option 2. With piped input, `vanta login` goes directly to the client credentials prompts. Credentials are stored in the OS keychain when available (macOS Keychain or Windows Credential Manager), matching the previous Go CLI (`com.vanta.cli` / `oauth`). Your API base is saved to `~/.vanta/config.json`.

To sign out, run `vanta logout`. It removes the saved credentials.

To check which organization, user, role and scopes the saved login authenticates as, run `vanta whoami`.

### Sign in with your browser (beta)

To sign in as yourself, press Enter or choose option 1 at the `vanta login` prompt. Use `--browser` to go directly to browser sign-in.

```bash
vanta login --browser
```

Approve access in the browser window that opens. The CLI then calls the API as you, limited to what your Vanta role allows, and refreshes its token automatically. `vanta logout` also revokes the sign-in. If the browser can't reach the machine running the CLI (for example over SSH), add `--no-open`, open the printed URL yourself, and paste back the URL the browser was redirected to.

Browser sign-in is rolling out gradually and may not be enabled for your workspace yet. If sign-in fails with `server_error`, run `vanta login` and choose option 2 to use client credentials.

The CLI keeps one login at a time. Signing in with the browser replaces saved client credentials, and signing in with client credentials replaces (and revokes) a browser sign-in.

You can also pass credentials via environment variables or flags:

| Option | Flag | Environment variable |
| --- | --- | --- |
| Client ID | `--client-id` | `VANTA_CLIENT_ID` |
| Client secret | `--client-secret` | `VANTA_CLIENT_SECRET` |
| OAuth scope | `--scope` | `VANTA_OAUTH_SCOPE` |
| API base URL | `--api-base` | `VANTA_API_BASE` |
| Web app URL (`--browser` only) | `--web-base` | `VANTA_WEB_BASE` |

A client secret from a flag or environment variable always uses client credentials, even after a browser sign-in.

Default API base: `https://api.vanta.com/v1`. The API base must be one of the Vanta regions: `https://api.vanta.com/v1`, `https://api.eu.vanta.com/v1`, `https://api.aus.vanta.com/v1` or `https://api.vanta-gov.com/v1`. Any other value is rejected before credentials are used.  
Default web app URL: `https://app.vanta.com`  
Default scope: `vanta-api.all:read vanta-api.all:write`

## Quick start

For guided agent workflows, run `vanta skills list`, then `vanta skills read --name <name>`.

```bash
# List controls
vanta controls list --page-size 50

# Get a policy
vanta policies get --id code-of-conduct-bsi

# List controls for a framework
vanta frameworks list-controls --id soc2

# Find tests that need attention
vanta tests list --status-filter NEEDS_ATTENTION
```

## What you can manage

| Resource | Command |
| --- | --- |
| Controls | `vanta controls` |
| Policies | `vanta policies` |
| Documents | `vanta documents` |
| Tests | `vanta tests` |
| People | `vanta people` |
| Business units | `vanta business-units` |
| Issues | `vanta issues` |
| Personnel notification settings | `vanta personnel-notification-settings` |
| Program scopes | `vanta program-scopes` |
| Vendor assessment types | `vanta vendor-assessment-types` |
| Vendor risk attributes | `vanta vendor-risk-attributes` |
| Groups | `vanta groups` |
| Frameworks | `vanta frameworks` |
| Users | `vanta users` |
| Vulnerabilities | `vanta vulnerabilities` |
| Vulnerable assets | `vanta vulnerable-assets` |
| Vulnerability remediations | `vanta vulnerability-remediations` |
| Contracts | `vanta contracts` |
| Risk scenarios | `vanta risk-scenarios` |
| Monitored computers | `vanta monitored-computers` |
| Vendors | `vanta vendors` |
| Discovered vendors | `vanta discovered-vendors` |
| Integrations | `vanta integrations` |
| Event logs | `vanta event-logs` |
| Customer Trust accounts, questionnaires, exports, and tags | `vanta customer-trust` |
| Knowledge Base answers and resources | `vanta knowledge-base` |
| Trust Center configuration, content, access, and subscribers | `vanta trust-centers` |

Run `vanta <resource> --help` for the full list of actions on each resource.

## Useful flags

| Flag | Description |
| --- | --- |
| `--dry-run` | Print the request without sending |
| `--pretty` | Pretty-print JSON output (on by default; `--no-pretty` prints compact JSON, also in agent mode) |
| `--verbose` | Log request details to stderr |
| `--agent-mode` | Optimize output for AI coding agents (TOON; auto-detected in known agent runtimes, `--no-pretty` switches back to JSON) |

## Updates

The CLI periodically checks GitHub Releases for a newer version (cached for 24h in `~/.vanta/update-check.json`) and prints a notice on stderr when one is available. Checks are skipped for `dev` builds, non-TTY stderr, CI, agent mode, or when `VANTA_NO_UPDATE=1`.

To upgrade:

```bash
curl -fsSL https://raw.githubusercontent.com/OpenVanta/cli/main/scripts/install.sh | bash
```

## Development

Requires Node 22+ and pnpm 12. Bun is required to build standalone binaries.

```bash
pnpm install
pnpm generate   # OpenAPI → src/generated
pnpm dev version
pnpm typecheck
pnpm test
pnpm build              # generate + bundle for Node
VANTA_VERSION=0.2.0 pnpm build:binaries
```

The typed API client is generated from [`api-spec.json`](api-spec.json) with [`@hey-api/openapi-ts`](https://heyapi.dev/).

### Releasing

Releases are cut from `main`, usually after a few PRs have merged. From an up-to-date checkout, run:

```bash
pnpm release minor --dry-run   # preview the next version and the changes it ships
pnpm release minor             # or patch / major
```

The command tags the latest commit on `main` with the next version (for example `v1.4.0` → `v1.5.0`), shows the changes since the last release, and asks before pushing the tag. Pushing the tag starts the [Release workflow](.github/workflows/release.yml), which builds, signs, and publishes the binaries to GitHub Releases. The command requires an authenticated [GitHub CLI](https://cli.github.com/). It verifies that the fetched commit matches the tip of OpenVanta/cli’s `main` branch, is unreleased, and has a successful CI run triggered by a push to `main`. These checks also apply to `--dry-run` and `--yes`.

Pick the bump by what changed since the last release:

- `patch`: bug fixes only
- `minor`: new commands, flags, or other backwards-compatible features
- `major`: breaking changes, such as a removed or renamed command or flag

#### Testing a release

To run the [release integration test](src/tests/release.test.ts) with local Git repositories and simulated GitHub responses, run `pnpm exec tsx --test src/tests/release.test.ts`.

To check the preview against GitHub, sign in with `gh auth login` if needed. Run these commands from the branch you're testing. Replace `origin` if your OpenVanta/cli remote has a different name.

```bash
gh api repos/OpenVanta/cli/git/ref/heads/main --jq .object.sha
git ls-remote --tags origin
pnpm release patch --dry-run
git rev-parse refs/remotes/origin/main
git ls-remote --tags origin
```

The preview should show the next patch version, the short SHA of the GitHub main tip, and the changes since the last release. Check that the two full commit SHAs match and that the remote tag list is unchanged. A successful preview ends with `Dry run: no tag created.` The fetch may bring existing remote tags into your local checkout.

If the tip is already released or has no successful push CI run on `main`, the preview should stop with an error.
