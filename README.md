# Whisperr agent kit

![Whisperr](assets/icon.png)

Install [Whisperr](https://whisperr.net) with the coding agent you already
use. Whisperr finds the users who are about to churn and sends the right
message at the right time. This kit connects your agent to the Whisperr MCP
server and gives it three skills:

| Skill | What it does |
|---|---|
| `whisperr-install` | Sets up Whisperr in one go: finds the moments that matter in your existing analytics and code, matches them to the full event plan, installs the latest SDK, wires identify/reset, events, properties, consent, push and billing, builds before and after (no new errors), registers the events, and checks the install with the server. It reports `verified` only when the server has seen real events. |
| `whisperr-insights` | Answers retention questions ("how many users are at risk, and why?") from your live Whisperr data. Changes, such as pausing or resuming an intervention, apply when you ask. Retiring an event waits for your confirmation in the chat. Test sends, bulk deletes and team changes are not in the plugin. |
| `whisperr-keep-in-sync` | Checks every code change that touches tracked events, so a refactor does not silently stop an event, and adds or retires events after an install (retiring needs your confirmation). |

Supported stacks: Swift/iOS, React Native/Expo, Flutter, web (React,
Next.js, any JS app) and Node. Python, PHP and .NET follow the
[docs](https://docs.whisperr.net/).

MCP servers (Streamable HTTP, OAuth 2.1):

| URL | Tools | Use it for |
|---|---|---|
| `https://mcp.whisperr.net/plugin` | 43 tools for the three skills | The plugin, and most clients |
| `https://mcp.whisperr.net/install` | 41 install tools | Coding agents that only set up Whisperr, and runs without a browser |
| `https://mcp.whisperr.net/mcp` | Every tool | Full workspace administration |

The first tool call opens a browser sign-in. You pick your Whisperr app and
approve scopes: `data:read`, `install:write` and `changes:propose` (make
workspace changes; not on `/install`). `/plugin` asks for all three, so an owner
or admin must approve it. Each URL has its own sign-in: when you change the URL,
you sign in again. You need a Whisperr account.

**Setup only, or full administration?** Every "MCP server only" command below
also works with `/install` or `/mcp` in place of `/plugin`. A ready setup-only
config for Claude Code and clients that read the same format is
[`snippets/install.mcp.json`](snippets/install.mcp.json): save it as
`.mcp.json` in your repository. Do not add it next to the plugin:
`/plugin` already has the setup tools.

## Install

### Claude Code

In a Claude Code session:

```text
/plugin marketplace add WhisperrAI/whisperr-agent-kit
/plugin install whisperr@whisperr
```

Or from your shell:

```bash
claude plugin marketplace add WhisperrAI/whisperr-agent-kit
claude plugin install whisperr@whisperr
```

Restart the session, run `/mcp`, select `whisperr` and sign in. Then ask:
"Install Whisperr in this app."

MCP server only (no skills):
`claude mcp add --transport http whisperr https://mcp.whisperr.net/plugin`

### Cursor

[![Add Whisperr MCP server to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=whisperr&config=eyJ1cmwiOiJodHRwczovL21jcC53aGlzcGVyci5uZXQvcGx1Z2luIn0%3D)

Deeplink (paste into a browser):
`cursor://anysphere.cursor-deeplink/mcp/install?name=whisperr&config=eyJ1cmwiOiJodHRwczovL21jcC53aGlzcGVyci5uZXQvcGx1Z2luIn0=`

For the skills and the rule, copy [`rules/whisperr.mdc`](rules/whisperr.mdc)
to `.cursor/rules/whisperr.mdc` and the [`skills/`](skills/) folders to
`.cursor/skills/`. To let the agent install a server key, also copy
[`scripts/install-server-key.mjs`](scripts/install-server-key.mjs) to
`.cursor/scripts/`. The full plugin (MCP server, skills and rule) is also
available from the Cursor Marketplace after review.

### VS Code (GitHub Copilot agent mode)

[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_Whisperr-0098FF)](https://vscode.dev/redirect/mcp/install?name=whisperr&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.whisperr.net%2Fplugin%22%7D)

Or from your shell:

```bash
code --add-mcp '{"name":"whisperr","type":"http","url":"https://mcp.whisperr.net/plugin"}'
```

### Codex and ChatGPT

Codex CLI, plugin with skills:

```bash
codex plugin marketplace add WhisperrAI/whisperr-agent-kit
codex plugin add whisperr@whisperr
```

MCP server only:

```bash
codex mcp add whisperr --url https://mcp.whisperr.net/plugin
codex mcp login whisperr
```

ChatGPT and the Codex app: install **Whisperr** from the plugin directory
after it is listed. Until then, add `https://mcp.whisperr.net/plugin` as a
custom MCP connection in ChatGPT developer mode.

### Grok Build and Grok Bot

Grok Build reads Claude Code plugins, skills and `.mcp.json` files, so an
install made for Claude Code also works there. MCP server only:

```bash
grok mcp add --transport http whisperr https://mcp.whisperr.net/plugin
```

Grok Bot: under **Connect apps**, choose **Add a custom connector**, type
**Remote HTTPS**, and enter `https://mcp.whisperr.net/plugin`. Then sign in from
the **Connect** card.

### Windsurf (Devin Desktop)

Devin Local agent:

```bash
devin mcp add whisperr https://mcp.whisperr.net/plugin
```

Legacy Cascade agent: add this to `mcp_config.json`
(`~/.config/devin/mcp_config.json`; older Windsurf installs use
`~/.codeium/windsurf/mcp_config.json`):

```json
{
  "mcpServers": {
    "whisperr": { "serverUrl": "https://mcp.whisperr.net/plugin" }
  }
}
```

Copy [`snippets/windsurf-whisperr.md`](snippets/windsurf-whisperr.md) to
`.windsurf/rules/whisperr.md`.

### Lovable, Bolt, Replit, Rork and other app builders

Use the copy-prompt fallback: [`snippets/copy-prompt.md`](snippets/copy-prompt.md).
Paste your publishable key and event list into the prompt, then paste the
prompt into the tool. Replit also accepts a custom remote MCP server URL.

### Cloud agents, CI and other runs without a browser

The browser sign-in cannot finish there. A workspace owner or admin creates
an install token in the Whisperr dashboard (**Integrations → Your code →
Coding agent → Agent without a browser**) and stores it as
`WHISPERR_INSTALL_TOKEN` where the agent runs. The agent sends it as
`Authorization: Bearer …` to `https://mcp.whisperr.net/install`. The token
works in one app, can register events more than once, and expires 60 minutes
after it was created. Configs for Claude Code, Codex, Cursor and plain HTTP:
[`skills/whisperr-install/references/headless.md`](skills/whisperr-install/references/headless.md).
The plugin's own MCP config stays on the browser sign-in.

### Any other MCP client

```json
{
  "mcpServers": {
    "whisperr": { "type": "http", "url": "https://mcp.whisperr.net/plugin" }
  }
}
```

## Rules for your repository

Agents follow short repository rules better than on-demand skills. Paste
the block that fits your agent into your repository. `AGENTS.md` and
`CLAUDE.md` load in every session; the Cursor and Windsurf rules load when
the agent works on matching code:

| Agent | File in your repo | Source |
|---|---|---|
| Codex, Cursor, Copilot, most agents | `AGENTS.md` | [`snippets/AGENTS.md`](snippets/AGENTS.md) |
| Claude Code | `CLAUDE.md` | [`snippets/CLAUDE.md`](snippets/CLAUDE.md) |
| Cursor | `.cursor/rules/whisperr.mdc` | [`rules/whisperr.mdc`](rules/whisperr.mdc) |
| Windsurf | `.windsurf/rules/whisperr.md` | [`snippets/windsurf-whisperr.md`](snippets/windsurf-whisperr.md) |

Replace the `<…>` placeholders with your SDK package, version, init file and
key variable. The `whisperr-install` skill offers to do this for you.

## What this kit runs, sends and stores

- The kit contains manifests, skills, rules, images and one script that your
  agent can run, `scripts/install-server-key.mjs` (Node, no packages). It runs
  nothing and installs no packages by itself. Your agent runs
  the commands that the skills describe (package install, build, analyze), in
  your terminal, with your approval settings.
- **Server key.** After you approve it once, the script gets a new server key
  from `api.whisperr.net` and adds it to your backend's `.env`. It stops if git
  tracks the file or does not ignore it, or if a key is there. It never prints
  the key. The key can send events, but cannot read users or manage your
  workspace. You can revoke it in **Settings → API keys**.
- The only other network destination the kit configures is the Whisperr MCP server
  `mcp.whisperr.net` (`/plugin`, or `/install` and `/mcp` when you choose them), operated by
  Whisperr. It uses your browser sign-in, or the install token you create. Your agent sends it
  tool arguments: event definitions (code, name, property schema), synthetic
  test events, deployment identifiers such as a commit SHA, and your
  questions about your data.
- Whisperr tools never return delivery addresses (email, phone, push
  tokens), provider credentials or existing server keys. The app's
  publishable key (`wpk_…`) is public by design and can be read, and a key or
  install token the agent creates is shown to that agent once. Changes to your workspace apply when the
  agent calls the tool. Pausing or resuming an intervention applies when
  you ask. Retiring an event waits for your confirmation in the chat. Test
  sends, bulk deletes and team changes are only on `/mcp`.
- The skills tell your agent to send `first_name` as the only name trait and
  to send email and phone only as channels. When your app asks users
  whether it may email them, the agent passes their answer as
  `emailOptedIn`; when it does not ask, the flag is left out, and it is
  never `true` for a user who did not agree. Your answer to "Does your
  signup get permission to email users?" in the dashboard decides the rest:
  Yes opts app-sent emails in unless the user declined, Per user needs the
  user's yes, and No or no answer leaves consent to your backend with the
  server key. The skills install the latest SDK version
  (https://docs.whisperr.net/sdk-versions.json).

Privacy policy: https://whisperr.net/privacy/ · Terms:
https://whisperr.net/terms/ · Security: https://whisperr.net/security/

## Repository layout

| Path | For |
|---|---|
| `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.mcp.json` | Claude Code plugin and marketplace |
| `.cursor-plugin/plugin.json`, `rules/` | Cursor plugin |
| `plugin.json`, `mcp.json` | Portable [Agent Plugins](https://agent-plugins.org) package, with the OpenAI listing under `extensions.com.openai` (ChatGPT and Codex) |
| `.agents/plugins/marketplace.json` | Codex repo marketplace |
| `skills/` | The three skills (shared by every agent) |
| `snippets/` | `AGENTS.md`, `CLAUDE.md` and Windsurf blocks, copy-prompt fallback, `install.mcp.json` (setup-only MCP config) |
| `registry/server.json` | Official MCP Registry entry `net.whisperr/whisperr` (`/plugin`, `/install` and `/mcp`) |
| `scripts/install-server-key.mjs` | Puts a server key in a git-ignored `.env` without printing it |
| `scripts/validate.py` | Manifest, schema and skill checks (CI) |
| `scripts/build-openai-zip.sh` | Builds `dist/whisperr-openai-plugin.zip` for the OpenAI plugin portal |
| `REVIEWER-NOTES.md` | Test-account text for the OpenAI portal's Review details (not in the ZIP) |
| `PUBLISHING.md` | Submission steps for each directory |

## Develop

```bash
pip install jsonschema pyyaml
python3 scripts/validate.py --require-schema
python3 -m unittest discover -s scripts -p '*_test.py'
node --test scripts/install-server-key.test.mjs
claude plugin validate --strict .claude-plugin/plugin.json
./scripts/build-openai-zip.sh
```

Raise `version` in `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`
and `plugin.json` together for every release, then tag `vX.Y.Z`. The release
workflow attaches the OpenAI ZIP to the GitHub release.

## Formats used (checked 2026-10-05)

- Claude Code plugins, marketplaces, `.mcp.json` and skills:
  https://code.claude.com/docs/en/plugins-reference ·
  https://code.claude.com/docs/en/plugins/marketplace-reference ·
  https://code.claude.com/docs/en/plugins/publish ·
  https://code.claude.com/docs/en/skills
- Claude plugin directory: https://claude.com/docs/plugins/submit ·
  https://claude.com/docs/plugins/pre-submission-checklist
- Cursor plugins and MCP install links:
  https://cursor.com/docs/reference/plugins ·
  https://cursor.com/docs/mcp/install-links
- VS Code MCP install URLs:
  https://code.visualstudio.com/api/extension-guides/ai/mcp
- Grok Build and Grok Bot (checked 2026-12-30):
  https://docs.grok.com/build/features/skills-plugins-marketplaces.md ·
  https://docs.grok.com/build/features/mcp-servers.md ·
  https://docs.grok.com/build/agents-window/reference/plugins.md ·
  https://docs.grok.com/grok-bot/mcp.md ·
  https://github.com/xai-org/plugin-marketplace
- OpenAI plugins (ChatGPT and Codex):
  https://developers.openai.com/plugins/build/plugins ·
  https://developers.openai.com/plugins/deploy/submission ·
  https://learn.chatgpt.com/docs/extend/mcp
- Agent Plugins schemas: https://agent-plugins.org/schemas/1.0.0/plugin.schema.json
- Windsurf / Devin Desktop MCP: https://docs.devin.ai/desktop/cascade/mcp
- Official MCP Registry:
  https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/remote-servers.mdx ·
  https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/authentication.mdx

## License

MIT. See [LICENSE](LICENSE). Issues and questions:
https://github.com/WhisperrAI/whisperr-agent-kit/issues
