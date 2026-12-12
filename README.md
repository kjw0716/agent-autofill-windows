<div align="center">

# Agent Autofill for Windows

**Let Claude sign in, sign up and fill forms for you, without your passwords ever entering the chat.**

An MCP server + Chrome extension that reads a credential from a local vault, checks the page's real
origin against an allow-list you approved, and types it into the page itself. The agent only learns
which fields were filled.

[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white)](#quick-start)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](#quick-start)
[![Chrome](https://img.shields.io/badge/Chrome-120%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#load-the-extension)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-0F766E?style=flat-square)](LICENSE)
[![Upstream](https://img.shields.io/badge/upstream-nyo--solutions%2Fagent--signin-6E7681?style=flat-square)](https://github.com/nyo-solutions/agent-signin)
[![Tests](https://img.shields.io/badge/tests-40%20passing-3DDC97?style=flat-square)](#development)

**English** · [简体中文](README.zh-CN.md)

</div>

```
 AI agent ──fill_login("github.com", tab 123)──▶ agent-autofill (MCP) ──▶ Chrome extension ──▶ page
    ◀──────── { filled: [username, password] } ──   reads vault · checks allow-list · audits
```

## Why this exists

Agents that drive a browser keep stopping at login forms, and handing an agent a plaintext password
puts the secret into its context, its logs and its tool calls. This tool removes the hand-off: the
agent asks for *a login by name*, and the local server reads the secret from your own vault, verifies
the page's origin in the browser, and types it into the page.

This repository is a Windows-focused fork of [nyo-solutions/agent-signin](https://github.com/nyo-solutions/agent-signin)
(Apache-2.0): Chrome native messaging, the approval dialog, sockets and the test suite are ported so
the whole thing installs and runs on Windows 10/11, and CI runs the full suite on windows-latest.

## What it does

| Tool | What it does |
| --- | --- |
| `list_logins` | Login, identity and card names, saved sites, approved origins and which fields exist. No secrets. |
| `request_authorization` | Shows **you** a dialog (Deny / Allow 1 hour / Always allow) for a login, identity or card. The agent cannot approve. |
| `fill_login` | Fills username, password, TOTP and custom fields (API keys, client secrets, certificates, checkboxes) into a page, optionally submits. Refuses unless the page's real origin is approved. |
| `save_from_page` | Saves a value shown on a page (API key "shown once", client secret, 2FA secret) straight into the vault: the agent points at the element, the value never passes through it. |
| `fill_signup` | Fills a registration form from a saved identity plus a generated password, saves that password to the vault first, then approves the login for the site. |
| `fill_details` | Fills checkout, shipping, billing and contact forms from an identity and/or a payment card, including approved payment iframes. Never ticks consent boxes. |

- **Secrets never enter the agent's context.** Tests assert that no tool result contains a password,
  username or personal detail.
- **The origin is checked by the browser**, not taken from the agent, so a prompt-injected agent can't
  fill your login into a look-alike site.
- **Approvals are yours.** Exact sites or wildcards (`https://*.example.com`, `http://localhost:*`),
  permanent or for one hour, per login / identity / card.
- **Passwords only go into password fields.** Fills run in an isolated JavaScript world, and every
  action is logged without values.

## Quick start

Requirements: Windows 10 or 11, Node.js 22 or newer, and Chrome 120 or newer.

```powershell
git clone https://github.com/kjw0716/agent-autofill-windows.git
cd agent-autofill-windows
npm ci
node src\cli.js install          # registers the Chrome native-messaging host (HKCU registry)
node src\cli.js doctor
```

`install` prints the extension ID and writes a `native-host.cmd` wrapper into
`%USERPROFILE%\.config\agent-autofill\`.

### Load the extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** → select the `extension` folder of this repository.
3. Confirm the ID is **`efjfpgccejkkailhmopnddbcleklbedb`**.
4. Run `node src\cli.js doctor` again: the profile should show as connected.

### Register the MCP server with Claude

Claude Code (user scope), pointing at the repo's launcher:

```powershell
claude mcp add --scope user agent-autofill -- node "C:\path\to\agent-autofill-windows\src\server.js"
```

Claude Desktop: add this under `mcpServers` in `claude_desktop_config.json` (the MSIX build keeps it
under `%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\`):

```json
{
  "mcpServers": {
    "agent-autofill": {
      "command": "C:\\path\\to\\agent-autofill-windows\\scripts\\run-mcp.cmd",
      "args": []
    }
  }
}
```

`scripts\run-mcp.cmd` sets `AGENT_AUTOFILL_HOME` and starts the stdio server; replace the path with
this repository's location. Restart the app afterwards.

### Save a login

Passwords go through stdin, never the chat or a process argument list:

```powershell
'YOUR-PASSWORD' | node scripts\add-login.mjs github --url https://github.com --user you@example.com
```

Custom fields (API keys, client secrets) are added later by the agent with `save_from_page`.

### Approve a site

The first fill on a new site opens a Windows dialog: **Deny / Allow 1 hour / Always allow**.
Only you can approve. Pre-approve without the dialog with:

```powershell
node src\cli.js allow github https://github.com
node src\cli.js allow "*" "https://*.example.com"   # wildcard, broader
node src\cli.js list
```

## Policy and vault

Everything lives under `%USERPROFILE%\.config\agent-autofill\`:

| File | Purpose |
| --- | --- |
| `policy.yaml` | Allow-list (`grants`) and vault configuration. Starts empty. |
| `vault.json` | Local vault (`type: env`, no external account, file-backed). |
| `native-host.json` / `native-host.cmd` | Chrome native-messaging manifest and wrapper. |
| `run-mcp.cmd` | stdio launcher for Claude Desktop / Claude Code (in `scripts/`, repo copy). |

The default vault is local and file-backed; Bitwarden/Vaultwarden (`type: bitwarden`) and CI
environment variables (`AGENT_AUTOFILL_*`) work too. See upstream's
[vault documentation](https://github.com/nyo-solutions/agent-signin) for those adapters.

## Windows changes over upstream

- Chrome native messaging: manifest written to `~/.config/agent-autofill/native-host.json` and
  registered under `HKCU\Software\Google\Chrome\NativeMessagingHosts`, with a `.cmd` wrapper,
  because Chrome starts native hosts through the registry on Windows.
- Per-profile bridge uses named pipes (`\\.\pipe\agent-autofill-bridge-<profile>`) plus
  `bridge-<profile>.json` markers, since Node cannot listen on a filesystem Unix socket on Windows.
- Approval dialog is a PowerShell WinForms window (Deny / Allow 1 hour / Always allow).
- The local vault can persist to `vault.json` (`vault_file`), so registrations survive restarts.
- `bw` (Bitwarden CLI) accepts Node scripts and `.cmd` wrappers, which Windows cannot exec directly.
- Tests: fake `bw`, socket bridges, Playwright Chromium paths and native-host registration are
  cross-platform; `npm test` is green on Windows, and CI runs it on `windows-latest`. macOS and Linux
  use the upstream code paths; run the suite locally there after installing Playwright Chromium.

## Development

```powershell
npm ci
npm test                              # 40 tests, needs Playwright Chromium:
npx -y playwright@1.66.0 install chromium
node src\cli.js doctor
```

The suite covers policy parsing, grants, TOTP vectors, vault saving, concurrency locks, extension
version checks, and a full end-to-end run: real MCP server over stdio, a local login/checkout/API-key
site, Playwright's Chromium over CDP, and the Chrome extension + native host channel.

## Repository layout

```
bin/                Node entry points (agent-autofill, agent-autofill-mcp)
extension/          Chrome MV3 extension (fill-page.js, background worker)
lib/server.js       Library API: createAutofill, unlockBitwarden (no extension required)
src/                CLI, MCP server, policy, vaults, channels, audit
scripts/            add-login.mjs (password from stdin), run-mcp.cmd (stdio launcher)
test/               node:test suite + fixtures
```

## Credits

Original project: [agent-signin](https://github.com/nyo-solutions/agent-signin) by NYO Solutions,
Apache-2.0. This repository keeps the same license and adds Windows support; see
[NOTICE](NOTICE) for attribution and third-party licenses.

## License

Apache License 2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE).
