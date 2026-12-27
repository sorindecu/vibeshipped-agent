import { VERSION } from "./version.mjs";

export function helpText() {
  return `vibeshipped ${VERSION}
Zero-install CLI for Vibe Shipped live MCP audit, reliability, and directory data.

Usage:
  vibeshipped <command> [options]
  npx vibeshipped <command> [options]
  npx github:sorindecu/vibeshipped-agent <command> [options]

Commands:
  audit [path]           Audit local MCP config files or --servers
  reliability [slug]     Reliability leaderboard, or one server card
  find <query>           Find remote MCP servers for a task (alias: search)
  info <slug>            One-server summary card (alias: check)
  help                   Show this help

Global flags:
  --json                 Print the live API JSON
  --base-url <url>       API origin (default: https://vibeshipped.io)
  --help, -h             Show help
  --version, -v          Show version

audit:
  Auto-discovers .mcp.json, .cursor/mcp.json, mcp.json, and the OS-standard
  claude_desktop_config.json when no path is given.
  --servers <list>       Comma-separated slugs or URLs
  --probe                Live-probe unmatched public hosts (?probe=1)
  --markdown, --md       Print the API Markdown report
  --fail-under <score>   Exit 1 if Deferred-Search Readiness < score
  --fail-on-cliff        Exit 1 if the 50-tool cliff is triggered

reliability:
  --category <cat>       Filter by category
  --no-auth              Only servers that need no sign-in
  --sort <mode>          reliable | fastest | stable (default: reliable)
  --limit <n>            Rows to print (default: 15)

find:
  --limit <n>            Max results, 1-5 (API default: 3)

Examples:
  npx vibeshipped audit
  npx vibeshipped audit .mcp.json --fail-under 70 --fail-on-cliff
  npx vibeshipped audit --servers vibeshipped,https://mcp.context7.com/mcp --probe
  npx vibeshipped reliability --no-auth --sort fastest --limit 10
  npx vibeshipped reliability vibeshipped
  npx vibeshipped find "query a Postgres database"
  npx vibeshipped info vibeshipped --json

Numbers come only from live https://vibeshipped.io responses. Honors NO_COLOR.
`;
}
