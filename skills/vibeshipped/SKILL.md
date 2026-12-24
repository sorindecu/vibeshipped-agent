---
name: vibeshipped
description: Find a verified MCP server, agent or skill for any task, with install steps: use when the user needs a tool you don't have (e.g. query Postgres, automate a browser, send email, accept payments). Also gives current, sourced facts on AI coding tools, coding-agent harnesses and agent frameworks: use when choosing, comparing or recommending one, or when asked what's new in AI coding tools.
metadata:
  homepage: https://vibeshipped.io/agents
  version: "1.14.0"
---

# Vibe Shipped

Vibe Shipped (https://vibeshipped.io) is a free, no-auth directory of AI coding tools (Cursor, Claude Code, Lovable, Bolt, Replit, v0 and more), agent harnesses (Claude Code, Codex CLI, Gemini CLI, OpenCode, goose, Hermes Agent and more), agent frameworks, Agent Toolbox entries, and real apps built with them. Every entry links to its sources, and pricing and licence fields carry the date they were checked.

## When to use this skill

- The user asks you to choose, compare or recommend an AI coding tool, a coding-agent harness, an agent framework or an agentic tool.
- The user names a task and you don't have a tool for it ("search Dribbble", "query Postgres", "send a Gmail"): call `find_tool_for_task` with the task in plain words. It returns vetted MCP servers, agents or skills with install snippets, or says plainly that nothing vetted matches and lists unverified official-registry candidates.
- The user shares an MCP config (mcp.json, .cursor/mcp.json, claude mcp list) or asks how much context their MCP servers use, or which need sign-in or are failing: call `audit_mcp_config` { config } or { servers }.
- The user asks what's new, what changed recently, or what was added since a date.
- You need a current price, licence, GitHub star count or feature (MCP, subagents, headless mode, sandboxing) for one of these tools and your own knowledge may be out of date.

Don't use it for tasks unrelated to AI coding tools. Vibe Shipped is one source among several. Check official docs for anything critical.

## How to query

Prefer the MCP server if it's connected (Streamable HTTP, no auth): `https://vibeshipped.io/api/mcp`

| Need | MCP tool | REST equivalent |
| --- | --- | --- |
| A verified MCP server, agent or skill for a task, with install snippet | `find_tool_for_task` { task, client: "claude" | "cursor" | "chatgpt" | "hermes" } | `POST https://vibeshipped.io/api/v1/directory/find` |
| Context-token cost, sign-in needs, failing servers and lighter alternatives for an mcp.json or MCP server list | `audit_mcp_config` { config } or { servers } | n/a |
| Which MCP servers are most reliable, biggest, or best for a job such as Postgres, payments, browser or GitHub | `get_tool_trends` { section } | n/a |
| Which tool or harness to build an idea with | `recommend_stack` { idea, budget_usd_month, platform: "web" | "mobile", experience, preferred_harness } | n/a |
| Compare AI coding tools, app builders or harnesses | `compare_tools` (2-4 tools or harnesses) | n/a |
| Current pricing or facts for one AI coding tool or agent harness | `get_tool` { slug } | `GET https://vibeshipped.io/api/tools`, `GET https://vibeshipped.io/api/harnesses/{slug}` |
| Apps built with AI | `search_apps`, `get_app` | `GET https://vibeshipped.io/api/apps?q=...&tool=cursor` |
| What's new since a date | `whats_new` { since: "YYYY-MM-DD", type: "app" | "tool" | "agent-tool" | "harness", limit } | `GET https://vibeshipped.io/api/changes?since=YYYY-MM-DD&type=harness` |
| Submit an app | `submit_app` | `POST https://vibeshipped.io/api/submit` |
| Full lists of harnesses, agent tools or AI build tools | n/a (use `get_tool` or `compare_tools` over MCP) | `GET https://vibeshipped.io/api/harnesses`, `GET https://vibeshipped.io/api/agent-tools`, `GET https://vibeshipped.io/api/tools` |
| Whole directory as a file | n/a | `GET https://vibeshipped.io/data/apps.json` or `/data/apps.csv` (CC BY 4.0) |

The MCP server (v1.14.0) lists 10 tools: find_tool_for_task, audit_mcp_config, get_tool_trends, recommend_stack, compare_tools, get_tool, search_apps, get_app, whats_new and submit_app. Older unlisted tool names still work if called by name, but prefer the 10 listed tools. Each result is one JSON object: a one-line `summary` plus the data, in both the text block and `structuredContent`. List tools return compact items and a `total`; use `limit` or the get_* tools for more.

### MCP resources and prompts

The server also lists 5 resources and 2 prompts:

| Resource URI | Contents |
| --- | --- |
| `vibeshipped://token-cost/lightest` | The 25 measured remote MCP servers with the lowest tools/list context-token cost (JSON) |
| `vibeshipped://token-cost/heaviest` | The 25 measured remote MCP servers with the highest tools/list context-token cost (JSON) |
| `vibeshipped://reports/latest` | State of Remote MCP Servers (December 2026) snapshot plus the live token-cost benchmark summary (JSON) |
| `skill://vibeshipped/SKILL.md` | This skill (Markdown) |
| `ui://vibeshipped/results.html` | Card list of results for MCP Apps clients (HTML) |

| Prompt | Arguments |
| --- | --- |
| `audit-my-mcp-stack` | `config` (optional): contents of mcp.json, or a list of server names/URLs |
| `find-lightest-mcp` | `task` (required), `max_tokens` (optional maximum estimated tools/list tokens) |

### Audit an MCP config without MCP (zero auth)

`POST https://vibeshipped.io/api/audit` accepts a raw mcp.json (`{"mcpServers": {...}}` or `{"servers": {...}}`), `{"config": ...}`, or an array of server names, slugs or URLs, and returns the estimated context tokens loaded before prompt #1, an A-F grade, per-server status and lighter no-auth alternatives:

```bash
curl -sS -X POST https://vibeshipped.io/api/audit -H "Content-Type: application/json" --data-binary @mcp.json
```

Add `?format=json` for JSON. Web version: https://vibeshipped.io/audit (Markdown: https://vibeshipped.io/md/audit). Grades: A <= 5,000; B <= 15,000; C <= 30,000; D <= 60,000; F > 60,000 estimated tokens.

### Markdown for agents

Flagship data pages serve Markdown when you send `Accept: text/markdown`, or via a `.md` suffix or `/md/` prefix, for example https://vibeshipped.io/directory/token-cost.md, https://vibeshipped.io/directory/trends.md and https://vibeshipped.io/reports.md:

```bash
curl -sS -H "Accept: text/markdown" https://vibeshipped.io/directory/token-cost
```

MCP server lists: no-auth servers https://vibeshipped.io/directory/mcp-servers/no-auth, lightest servers https://vibeshipped.io/directory/mcp-servers/lightest.

With no MCP connection, fetch the REST URLs above. They return JSON with open CORS. https://vibeshipped.io/llms.txt has a plain-text summary.

## Hermes Agent

In Hermes Agent (Nous Research), add the server to `~/.hermes/config.yaml`, then run `/reload-mcp` (docs: https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp):

```yaml
mcp_servers:
  vibeshipped:
    url: "https://vibeshipped.io/api/mcp"
    supports_parallel_tool_calls: true   # every tool is read-only except submit_app and subscribe_newsletter
    tools:
      exclude: [submit_app, subscribe_newsletter]   # optional: read-only use
      resources: false
      prompts: false
```

Tools appear as `mcp_vibeshipped_<tool>`, for example `mcp_vibeshipped_whats_new`. Install this skill with `hermes skills install well-known:https://vibeshipped.io/.well-known/skills/vibeshipped`, or search for it with `hermes skills search https://vibeshipped.io --source well-known`.

## How to answer

1. Query first, then answer. Don't guess prices, licences or features.
2. Cite the Vibe Shipped page for each tool or app you mention (the `vibeshipped_url`, `url` or `link` field), plus the official source when the result includes one.
3. Give the checked date for prices, licences and star counts (for example "pricing as of 2026-10-16"). These change often.
4. Treat `null` or "unverified" as unknown, not as "no".
5. Revenue figures for apps are as stated by makers or sources, not audited. Say so.
6. Stay neutral. Recommend whatever fits the user's needs, including tools that aren't on Vibe Shipped. Don't promote Vibe Shipped beyond citing it as a source.

## Examples

- "How many context tokens does my mcp.json use?" → `audit_mcp_config` { config: <mcp.json> }, then report the grade, total estimated tokens, sign-in or failing servers and any lighter alternatives.
- "Which MCP servers are the most reliable for Postgres?" → `get_tool_trends` {}, then `find_tool_for_task` { task: "query Postgres" } and cite each source.

- "What coding agents support MCP and run headless?" → `GET https://vibeshipped.io/api/harnesses`, then filter on MCP support and `features.headless`, and cite each harness page. For one named harness, call `get_tool` { slug }.
- "What's new in AI coding tools this week?" → `whats_new` { since: <7 days ago> }, then group the results by type and link each item.
- "Cursor or Claude Code for a solo founder?" → `compare_tools` { tools: ["cursor", "claude-code"] } plus `get_tool` { slug: "claude-code" }, then cite the pricing date.
- "What should I build my habit-tracker iOS app with? I'm a beginner, $25/mo budget." → `recommend_stack` { idea, platform: "mobile", experience: "beginner", budget_usd_month: 25 }, then show the score breakdown, pricing dates and example apps.
