# Publishing the Whisperr agent kit

Steps to list Whisperr in each agent directory. Checked against the vendor
docs on 2026-10-05 (Grok: 2026-12-30); states updated 2026-12-30. "Owner" marks who must act:
**George** (account owner, attestations, DNS, payments) or **eng**.

## Before any directory

| # | Item | Owner | State |
|---|---|---|---|
| 0.1 | `https://mcp.whisperr.net/plugin` answers over HTTPS: `401` with `WWW-Authenticate: Bearer resource_metadata=…` when unauthenticated; OAuth 2.1 with CIMD and DCR; scopes `data:read`, `install:write`, `changes:propose`, `offline_access` | eng | Live. `/plugin` and `/install` answer `401` with the header (checked 2027-01-02) |
| 0.2 | Every tool has `title` and `readOnlyHint` / `destructiveHint` / `idempotentHint` / `openWorldHint` | eng | Present on every tool. Some `idempotentHint` and `destructiveHint` values are wrong; see 0.9 |
| 0.3 | Privacy policy `https://whisperr.net/privacy/` | George | Live (v1.0, 2026-10-05) |
| 0.4 | Terms `https://whisperr.net/terms/` | George | Live |
| 0.5 | Support page `https://whisperr.net/support`. The manifests link it | George | Live (200, checked 2026-12-30) |
| 0.6 | Demo workspace "Whisperr Demo" with sample data; email + password login; no MFA, no email code, no magic link | George | Open |
| 0.7 | Video walkthrough of the 5 positive test cases (needed by OpenAI): `https://whisperr.net/review/whisperr-plugin-demo.mp4`, set as `review.demo_recording_url` in `plugin.json` | George | Live (200, checked 2026-12-30) |
| 0.8 | Self-test the server as a custom connector in Claude, ChatGPT developer mode, Claude Code, Codex, Cursor, Grok Build and Grok Bot; run every test case. In Cursor, confirm that OAuth accepts its redirect URI | eng + George | Open |
| 0.9 | The live server has `register_events` with `dry_run`, the four `wiring` statuses, and tool hints and descriptions that pass each directory's rules (whisperr-go #1109, merged 2026-12-30) | eng | Check on the live server |
| 0.10 | The live server has `start_setup`, `get_event_guide` with `format: "compact"`, and `register_events` with `skipped` and `wiring`. Merge or release the kit version that uses them after this | eng | Open |
| 0.11 | The live server has `prepare_server_key_install` on `/plugin` and `/install`, and `POST https://api.whisperr.net/mcp/server-key/claim`. Merge the kit version that uses them after this | eng | Open |

## 1. Claude: connector + plugin (Anthropic directory)

Docs: https://claude.com/docs/plugins/submit ·
https://claude.com/docs/plugins/pre-submission-checklist ·
https://claude.com/docs/connectors/building/submission

The plugin and the connector use `/plugin` in every directory: 43 tools that
cover the three skills and the OpenAI review cases. `/install` (setup only) and
`/mcp` (every tool) are in the MCP Registry and the docs, not in a second
directory listing. The reviewer account must be an owner or admin: `/plugin`
asks for all three scopes.

Anthropic asks for both: the remote MCP server as a **connector**, and this
repo as a **plugin bundle**.

1. **George:** use a paid claude.ai plan (Team/Enterprise: an Owner). In the
   claude.ai organization that submits, connect the GitHub account that can
   push to `WhisperrAI/whisperr-agent-kit`.
2. **eng:** `claude plugin validate --strict .claude-plugin/plugin.json`
   (Claude Code 2.1.281 or later; older versions warn on the directory
   listing fields).
3. **George — connector:** https://claude.ai/directory/manage → **Submit
   new** → **MCP connector**. URL `https://mcp.whisperr.net/plugin`; auth
   OAuth (CIMD/DCR); name Whisperr; icon `assets/logo.png`; docs
   `https://docs.whisperr.net/agents/`; privacy `https://whisperr.net/privacy/`;
   support (0.5); 3+ example prompts (use the positive cases in
   `plugin.json`); test account (0.6); data-handling answers; the policy
   acknowledgements.
4. **George — plugin:** same portal → **Submit new** → **Plugin bundle**.
   Repository `WhisperrAI/whisperr-agent-kit`, plugin path empty (repo root),
   tracked branch `main`. Select **Validate**, fix every **Blocking**
   finding, then fill **Data handling** and the four acknowledgements:
   - Reads or stores personal data: **Yes**, through the declared connector.
   - Sends data outside declared connectors: **Yes**. The server key helper
     (`scripts/install-server-key.mjs`) sends a single-use claim and its
     verifier to `https://api.whisperr.net/mcp/server-key/claim`.
   - Under 18: **No**.

   Keep **GitHub push webhook** and select **Submit for review**. Then
   **Set up push updates** (needs repo admin).
5. After approval select **Publish**. Later releases: raise `version`, merge
   to `main`; the directory scans each commit.

Self-hosted marketplace (works today, no review):
`/plugin marketplace add WhisperrAI/whisperr-agent-kit` then
`/plugin install whisperr@whisperr`.

## 2. OpenAI: ChatGPT + Codex plugin directory

Docs: https://developers.openai.com/plugins/build/plugins ·
https://developers.openai.com/plugins/deploy/submission

1. **George:** in https://platform.openai.com/settings/organization/general
   complete **business verification** for Whisperr. Submitters need the
   organization owner role or **Apps Management Write**.
2. **eng:** build the package: `./scripts/build-openai-zip.sh` →
   `dist/whisperr-openai-plugin.zip`. Each GitHub release `vX.Y.Z` also
   attaches this ZIP.
3. **George:** https://platform.openai.com/plugins → **Upload new or
   existing plugin** → choose the verified developer identity → upload the
   ZIP. Fix metadata and skill findings, then upload a corrected ZIP.
4. **George + eng — MCPs tab:** **Connect** the `whisperr` server. The
   portal shows a domain-verification token. **eng** serves it as plain text
   (only the token) at `https://mcp.whisperr.net/.well-known/openai-apps-challenge`.
   Then connect, complete OAuth with the demo account, and wait for the tool
   scan. Fix findings and **Rescan**.
5. **George — Review details:** the 5 positive and 3 negative test cases
   and the demo video (0.7) come from `plugin.json`. Enter the demo account
   credentials in the secure form (never in the ZIP), with the text from
   `REVIEWER-NOTES.md`.
6. **George:** **Submit for review**, accept the attestations. After
   approval select **Publish plugin**.
7. Later: skill or metadata changes need a new ZIP; MCP tool changes are
   rescanned from the server.

Codex without the directory (works today):
`codex plugin marketplace add WhisperrAI/whisperr-agent-kit` then
`codex plugin add whisperr@whisperr`.

## 3. Cursor Marketplace (also the Grok Build Marketplace)

Docs: https://cursor.com/docs/reference/plugins (section "Submitting a plugin")

1. The repo is public, MIT, and has `.cursor-plugin/plugin.json`, a committed
   logo (`assets/logo.svg`) and a README. Cursor reviews every update.
2. **George:** open https://cursor.com/marketplace/publish, sign in with the
   Whisperr Cursor account, submit `https://github.com/WhisperrAI/whisperr-agent-kit`.
3. Without the marketplace (works today): the "Add to Cursor" deeplink in
   the README.

## 4. Grok Build and Grok Bot

Docs: https://docs.grok.com/build/agents-window/reference/plugins.md ·
https://github.com/xai-org/plugin-marketplace/blob/main/CONTRIBUTING.md ·
https://docs.grok.com/grok-bot/mcp.md

Grok has two catalogs. Submit to both.

**A. Grok Build Marketplace** (Agents Window; `https://cursor.com/marketplace`).
It is the same marketplace and the same form as section 3, so one submission
covers both. It accepts the root `plugin.json` and `.cursor-plugin/plugin.json`;
this repo has both. Every update is reviewed by hand.

**B. xAI plugin marketplace** (Grok Build terminal). A pull request adds one
entry that points at this repo:

1. **eng:** merge the release to `main`, then get the full commit SHA:
   `git ls-remote https://github.com/WhisperrAI/whisperr-agent-kit.git HEAD`.
2. **eng:** fork `xai-org/plugin-marketplace`, branch from `main`, and add this
   to `plugins` in `.grok-plugin/marketplace.json`:

   ```json
   {
     "name": "whisperr",
     "description": "Install the Whisperr SDK, verify that events arrive, and answer retention questions from your Whisperr data.",
     "category": "development",
     "source": {
       "source": "url",
       "url": "https://github.com/WhisperrAI/whisperr-agent-kit.git",
       "sha": "<FULL_40_CHARACTER_COMMIT_SHA>"
     },
     "homepage": "https://docs.whisperr.net/agents/",
     "keywords": ["whisperr"],
     "domains": ["whisperr.net"]
   }
   ```

   Keep `keywords` and `domains` to our own brand. Generic words are sent back.
3. **eng:** `python3 scripts/generate-plugin-index.py`, then
   `python3 scripts/validate-catalog.py` and
   `python3 scripts/generate-plugin-index.py --check`. Commit the new index.
4. **George:** approve, then open the PR and fill in its template. CI and a
   code owner review it.
5. For each later release, change `sha` and generate the index again. Do not
   add a second entry.

**C. Grok Bot.** The Grok docs describe no separate form for its plugin
directory. After A is approved, search for Whisperr in Grok Bot's plugins. If
it is not there, ask the marketplace team in the same submission. **eng**
tests it first as a custom connector:

1. Under **Connect apps**, choose **Add a custom connector** → **Remote
   HTTPS** → `https://mcp.whisperr.net/plugin`. Sign in from the **Connect** card.
2. Run the test cases from `plugin.json`. Risky changes must show an approval
   card (elicitation).
3. Grok Bot does not show MCP prompts, so the skills carry the workflow.

## 5. Official MCP Registry (`net.whisperr/whisperr`)

**2.0.0 is published and active (2026-10-05).** 2.1.0 lists `/plugin` first, then
`/install` and `/mcp`. `/plugin` is live (0.1), so it can be published. The namespace is proven with the DNS TXT record
`v=MCPv1; k=ed25519; p=FqPSEDDJMimZd8suHKCtWNPVZv30FHcUmYGe7nyKDh0=` on the
apex `whisperr.net`. The Ed25519 private key is on George's Mac at
`~/.config/whisperr/mcp-registry/key.pem` (mode 600, never commit it).

Docs: https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/authentication.mdx ·
https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/remote-servers.mdx

Check:
`curl "https://registry.modelcontextprotocol.io/v0/servers?search=net.whisperr/whisperr"`.

To publish a new version (versions are immutable), raise `version` in
`registry/server.json`, then:

```bash
PRIVATE_KEY="$(/opt/homebrew/opt/openssl@3/bin/openssl pkey -in ~/.config/whisperr/mcp-registry/key.pem -noout -text | grep -A3 "priv:" | tail -n +2 | tr -d ' :\n')"
mcp-publisher login dns --domain whisperr.net --private-key "${PRIVATE_KEY}"
cd registry && mcp-publisher publish
```

## 6. VS Code / GitHub MCP Registry

The VS Code `@mcp` gallery reads the GitHub MCP Registry. Step 5 is
done, so check https://github.com/mcp for the current self-publish process. If it is
still manual, **George** emails `partnerships@github.com` with the registry
name `net.whisperr/whisperr`. The install link in the README works without a
listing.

## 7. Catalogs that need no review

Step 5 is done. Smithery (https://smithery.ai, paste the server URL);
check whether mcp.so, Glama and PulseMCP already import the registry entry.

## Release checklist (each version)

1. Raise `version` in `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`
   and `plugin.json` (CI fails when they differ).
2. `python3 scripts/validate.py --require-schema` and
   `claude plugin validate --strict .claude-plugin/plugin.json`.
3. Merge to `main`, tag `vX.Y.Z`, push the tag. The release workflow builds
   the OpenAI ZIP and attaches it to the GitHub release.
4. Upload the ZIP to the OpenAI portal (skills/metadata changes only).
   Claude and Cursor pick up the commit from GitHub.
5. Change `sha` in the xAI plugin marketplace entry (section 4B).
6. If `registry/server.json` changed, publish it (section 5).
