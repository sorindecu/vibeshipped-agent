# Vibe Shipped agent plugin & MCP server

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-sorindecu-vibeshipped-agent-4cd7dd34/badge.svg)](https://www.tensorblock.co/mcp/servers/github-sorindecu-vibeshipped-agent-4cd7dd34)

[![sorindecu/vibeshipped-agent MCP server](https://glama.ai/mcp/servers/sorindecu/vibeshipped-agent/badges/score.svg)](https://glama.ai/mcp/servers/sorindecu/vibeshipped-agent)

[Vibe Shipped](https://vibeshipped.io) is a daily, sourced directory of real apps people shipped with AI coding tools (Cursor, Claude Code, Lovable, Bolt, Replit, v0, Windsurf and more), plus AI build tools with dated official pricing, coding-agent harnesses and frameworks, revenue rankings (The Vibe Shipped 50) and a what's-new feed. Every entry links to its public source.

This repo holds the plugin, extension and config files so you can use Vibe Shipped from your coding agent. It does not contain the site source.

**MCP endpoint:** `https://vibeshipped.io/api/mcp` (Streamable HTTP, no auth, v1.14.0, 10 listed tools, 5 resources, 2 prompts)
**Official MCP Registry:** `io.github.sorindecu/vibeshipped` (v1.11.1)
**Docs:** https://vibeshipped.io/agents

## Install

| Client | One line |
|---|---|
| Claude (claude.ai / Desktop) | Claude Connectors Directory: https://claude.ai/directory/0104c021-7c40-4ecf-aa0a-5f8872f8e8e6 (or Customize > Connectors, search "Vibe Shipped") |
| Claude Code (plugin: MCP + skill) | `claude plugin marketplace add sorindecu/vibeshipped-agent && claude plugin install vibeshipped@vibeshipped` |
| Claude Code (MCP only) | `claude mcp add --transport http vibeshipped https://vibeshipped.io/api/mcp` |
| Cursor | [Install in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=vibeshipped&config=eyJ1cmwiOiJodHRwczovL3ZpYmVzaGlwcGVkLmlvL2FwaS9tY3AifQ==) or add `{ "mcpServers": { "vibeshipped": { "url": "https://vibeshipped.io/api/mcp" } } }` to `.cursor/mcp.json` |
| Codex CLI | `codex mcp add vibeshipped --url https://vibeshipped.io/api/mcp` |
| Gemini CLI | `gemini extensions install https://github.com/sorindecu/vibeshipped-agent` |
| goose | `goose session --with-streamable-http-extension https://vibeshipped.io/api/mcp` (persistent config: [`goose/goose-extension.yaml`](goose/goose-extension.yaml)) |
| Hermes Agent | add the `mcp_servers.vibeshipped` block below to `~/.hermes/config.yaml` |
| VS Code | `code --add-mcp '{"name":"vibeshipped","type":"http","url":"https://vibeshipped.io/api/mcp"}'` (workspace config: [`vscode/mcp.json`](vscode/mcp.json)) |
| Windsurf | add `{ "mcpServers": { "vibeshipped": { "serverUrl": "https://vibeshipped.io/api/mcp" } } }` to `~/.codeium/windsurf/mcp_config.json` |
| Cline | add `{ "mcpServers": { "vibeshipped": { "type": "streamableHttp", "url": "https://vibeshipped.io/api/mcp" } } }` to `cline_mcp_settings.json` |

Inside Claude Code you can also run `/plugin marketplace add sorindecu/vibeshipped-agent` then `/plugin install vibeshipped@vibeshipped`.

## CLI (`npx vibeshipped`)

Zero-install Node.js (>=18) CLI for the same live APIs. No runtime dependencies.

```bash
npx vibeshipped --help
npx vibeshipped audit
npx vibeshipped reliability --sort fastest --limit 10
npx vibeshipped find "query a Postgres database"
npx vibeshipped info vibeshipped
```

Also runnable from this repo: `npx github:sorindecu/vibeshipped-agent audit`.

`audit` auto-discovers `.mcp.json`, `.cursor/mcp.json`, `mcp.json`, and the OS-standard `claude_desktop_config.json`. Use `--json` or `--markdown` for machine-readable reports, `--probe` to live-probe unmatched public hosts, and `--base-url` to point at another origin.

CI / pre-commit:

```bash
npx vibeshipped audit --fail-under 70 --fail-on-cliff
```

`--fail-under <score>` exits 1 when the live Deferred-Search Readiness score is below the threshold. `--fail-on-cliff` exits 1 when the API reports the 50-tool cliff.

## MCP Context-Tax Auditor

See how many context tokens your MCP servers load before prompt #1, with an A-F grade: [vibeshipped.io/audit](https://vibeshipped.io/audit). Benchmark data: [vibeshipped.io/directory/token-cost](https://vibeshipped.io/directory/token-cost) (Markdown: [token-cost.md](https://vibeshipped.io/directory/token-cost.md)). Lists: [no-auth MCP servers](https://vibeshipped.io/directory/mcp-servers/no-auth), [lightest MCP servers](https://vibeshipped.io/directory/mcp-servers/lightest).

From a terminal or an agent, no auth or key:

```bash
curl -sS -X POST https://vibeshipped.io/api/audit -H "Content-Type: application/json" --data-binary @mcp.json
```

Add `?format=json` for JSON output. Over MCP, call `audit_mcp_config`.

## MCP Context-Tax PR Audit GitHub Action

Audit the MCP config in your repository on every pull request. The action sends `mcp.json`, `.mcp.json` and/or `.cursor/mcp.json` to `https://vibeshipped.io/api/audit`, writes the report to the job summary, and posts or updates one PR comment (repeat runs edit the same comment). It uses only bash and curl: no npm or Python install.

```yaml
name: MCP Context-Tax Audit
on: [pull_request]
permissions:
  contents: read
  pull-requests: write   # needed to post the PR comment
jobs:
  mcp-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: sorindecu/vibeshipped-agent@main
        id: mcp-audit
        with:
          # config-path: mcp.json          # default: audits mcp.json, .mcp.json and .cursor/mcp.json if present; or e.g. "mcp.json, .cursor/mcp.json"
          max-tokens: '15000'              # optional budget
          fail-on-exceed: 'false'          # 'true' fails the check when the budget is exceeded
          # post-comment: 'true'           # default on pull_request events
      - run: echo "Grade ${{ steps.mcp-audit.outputs.grade }}, ~${{ steps.mcp-audit.outputs.estimated-tokens }} tokens"
```

| Input | Default | Description |
|---|---|---|
| `config-path` | `mcp.json` | A path, or comma-separated paths. With the default, every standard config that exists (`mcp.json`, `.mcp.json`, `.cursor/mcp.json`) is audited. An explicit path that does not exist fails the step. JSONC comments and trailing commas are tolerated. |
| `max-tokens` | *(none)* | Optional estimated-token budget. Exceeding it adds a warning. |
| `fail-on-exceed` | `'false'` | `'true'` fails the step when estimated tokens exceed `max-tokens`. |
| `post-comment` | `'true'` | Post or update a PR comment on `pull_request` events when a token is available. |
| `github-token` | `${{ github.token }}` | Token for the PR comment. |

| Output | Description |
|---|---|
| `grade` | A-F context-budget grade, or `n/a` if no configured server has a measurement. With several config files: `path: grade; path: grade`. |
| `estimated-tokens` | Sum of estimated tools/list tokens across measured servers (and across config files). |
| `report` | The plain-text audit report. |

If no MCP config is found, the action writes a note to the summary and passes. If the audit API returns an error, the step fails. Comment failures (for example read-only tokens on pull requests from forks) only add a warning. Grades: A <= 5,000; B <= 15,000; C <= 30,000; D <= 60,000; F > 60,000 estimated tokens. Servers that need sign-in usually cannot be measured anonymously, so a total can be a lower bound. Implementation: [`action.yml`](action.yml) and [`scripts/mcp-audit.sh`](scripts/mcp-audit.sh).

## Hermes Agent

Add this to `~/.hermes/config.yaml`, then restart Hermes (tools show up as `mcp_vibeshipped_<tool>`):

```yaml
mcp_servers:
  vibeshipped:
    url: "https://vibeshipped.io/api/mcp"
    supports_parallel_tool_calls: true
    tools:
      exclude: [submit_app, subscribe_newsletter]
      resources: false
      prompts: false
```

Drop the `exclude` line if you want the two write tools. Install the skill too:

```bash
hermes skills install well-known:https://vibeshipped.io/.well-known/skills/vibeshipped
```

Results come back as JSON: the text block is an exact copy of `structuredContent`, with a one-line `summary` first, so Hermes keeps one copy instead of two.

## Tools (10 listed, v1.14.0)

Start with `find_tool_for_task` {"task":"query a Postgres database"}: top 3 verified, installable MCP servers, agents or skills in about 3 KB.

Read-only: `find_tool_for_task`, `audit_mcp_config`, `recommend_stack`, `compare_tools`, `get_tool`, `get_tool_trends`, `search_apps`, `whats_new`, `get_app`. Write (only on the user's request): `submit_app`.

- `audit_mcp_config` { config } or { servers }: audits an mcp.json or MCP server list for context-token cost (tools/list), sign-in needs, failing servers and schema drift, with an A-F context-budget grade and lighter no-auth alternatives.
- `find_tool_for_task`, `compare_tools` and `get_tool` include `estimated_tokens`, `tool_count`, `schema_drifted` and `auth_required` for listed MCP servers; `find_tool_for_task` accepts `no_auth_only` and `max_tokens` filters. `get_tool` and `compare_tools` accept bare service names such as `notion` or `stripe`.

**Resources (5):** `vibeshipped://token-cost/lightest`, `vibeshipped://token-cost/heaviest`, `vibeshipped://reports/latest`, `skill://vibeshipped/SKILL.md`, `ui://vibeshipped/results.html`.

**Prompts (2):** `audit-my-mcp-stack` (optional `config`), `find-lightest-mcp` (required `task`, optional `max_tokens`).

Server card: https://vibeshipped.io/.well-known/mcp/server-card.json

Older tool names (`list_tools`, `top_tools`, `get_vibe50`, `list_agent_tools`, `list_harnesses`, `get_harness`, `latest_apps`, `subscribe_newsletter`, `get_sponsorship_info`) still work but are no longer listed.

A2A agent card: https://vibeshipped.io/.well-known/agent-card.json

Writes: `submit_app` (adds an app to a review queue) and `subscribe_newsletter` (only with the user's own email).

## Layout

| Path | Used by |
|---|---|
| `.claude-plugin/marketplace.json`, `.claude-plugin/plugin.json` | Claude Code plugin marketplace + plugin |
| `.mcp.json` | MCP server for the Claude Code plugin and Cursor directory |
| `skills/vibeshipped/SKILL.md` | Agent skill (Claude Code, Cursor) |
| `bin/`, `src/`, `package.json` | `npx vibeshipped` CLI |
| `action.yml`, `scripts/mcp-audit.sh` | MCP Context-Tax PR Audit GitHub Action |
| `gemini-extension.json`, `GEMINI.md` | Gemini CLI extension |
| `goose/goose-extension.yaml` | goose config snippet |
| `vscode/mcp.json` | VS Code workspace MCP config |
| `registry/server.json` | Official MCP Registry entry (`io.github.sorindecu/vibeshipped`) |
| `smithery/smithery.yaml` | Smithery reference |
| `deeplinks.txt` | Cursor and VS Code install deeplinks |

## Data

The full directory is an open dataset under CC BY 4.0: https://vibeshipped.io/data/apps.json and https://vibeshipped.io/data/apps.csv.

## License

The config and manifest files in this repo are MIT licensed (see [LICENSE](LICENSE)). Vibe Shipped data is CC BY 4.0.

## Changelog

- **v1.14.0**: relevance and error-recovery update; `get_tool` and `compare_tools` resolve bare service names; `outputSchema` on core tools; shorter server instructions. 10 listed tools.
- **v1.13.0**: new `audit_mcp_config` (context-token cost, sign-in, failing servers, schema drift, A-F grade, lighter alternatives); `estimated_tokens`, `tool_count`, `schema_drifted` and `auth_required` on MCP server results; MCP resources and prompts. 10 listed tools.
- **v1.12.1**: skill file synced with https://vibeshipped.io/SKILL.md (9 listed tools).
- **v1.11.1** (2026-11-03): argument descriptions written in the words users ask with (`find_tool_for_task` task/client, `search_apps` q, `compare_tools` tools, `recommend_stack` idea); registry description "Find the right AI tool or MCP connector for a task; sourced directory of real AI-built apps." No renames, no behavior change. 9 listed tools.
- **v1.11.0**: optional `industry` input on `find_tool_for_task` and `search_apps`.
- **v1.10.1** (2026-10-28): `anthropic/alwaysLoad` on `find_tool_for_task` and `search_apps` so Claude Code's tool search loads them up front.
- **v1.10.0** (2026-10-28): shorter tool list (9 listed, older names still callable), every description starts with when to call it, `find_tool_for_task` accepts any client name and answers with examples when called without a task, new server instructions, install snippets for Windsurf and Cline.
- **v1.8.0** (2026-10-27): new `find_tool_for_task` (task, optional client): top 3 MCP servers, agents or skills verified working, each with source, last verified date and a paste-ready install snippet. Backed by the new directory at https://vibeshipped.io/directory (remote MCP servers probed daily with initialize and tools/list only). 17 tools.
- **v1.7.1** (2026-10-22): Hermes Agent support. Tool results are JSON (text = exact copy of `structuredContent`, with a `summary` line), smaller default list sizes with `limit` on `list_agent_tools` and `list_harnesses`, and a well-known skills index at https://vibeshipped.io/.well-known/skills/index.json.
- **v1.5.0** (2026-10-19): new `recommend_stack` and `get_tool`; `compare_tools` now takes 2-4 slugs across build tools, harnesses and Agent Toolbox entries. A2A agent card published. 16 tools.
- **v1.4.0**: 14 tools.
