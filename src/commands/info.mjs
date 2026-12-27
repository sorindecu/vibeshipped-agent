import { UsageError } from "../errors.mjs";
import { dash, formatNumber, jsonOut, yn } from "../format.mjs";
import { getJson } from "../http.mjs";
import { callMcpTool } from "../mcp-client.mjs";
import { honestyLabels, schemaStability } from "./reliability.mjs";

export async function runInfo(parsed, ctx) {
  const { flags, args } = parsed;
  const slug = (args[0] || "").trim();
  if (!slug) throw new UsageError("info requires a slug, e.g. vibeshipped info vibeshipped.");

  const tool = await callMcpTool(flags.baseUrl, "get_tool", { slug }, { fetchImpl: ctx.fetchImpl });
  const lookupSlug = tool.slug || slug;
  let reliability = tool.reliability || null;
  try {
    const oracle = await getJson(`${flags.baseUrl}/api/directory/reliability.json`, {
      fetchImpl: ctx.fetchImpl,
      timeoutMs: 60_000,
    });
    const match = Array.isArray(oracle.servers)
      ? oracle.servers.find((s) => String(s.slug || "").toLowerCase() === String(lookupSlug).toLowerCase())
      : null;
    if (match) {
      const { history, ...rest } = match;
      reliability = rest;
    }
  } catch {
    // Keep the reliability object already returned by get_tool.
  }

  const card = { tool, reliability };
  if (flags.json) {
    ctx.stdout.write(jsonOut(card));
    return 0;
  }
  ctx.stdout.write(formatInfo(tool, reliability, ctx.paint));
  return 0;
}

export function formatInfo(tool, reliability, paint) {
  const lines = [];
  lines.push(paint.bold(tool.name || tool.slug || "Unknown"));
  if (tool.slug) lines.push(`${tool.slug}${tool.category ? `  ·  ${tool.category}` : ""}`);
  lines.push("");
  lines.push(`Endpoint         ${dash(tool.url)}`);
  lines.push(`Status           ${dash(tool.status)}`);
  lines.push(`Auth required    ${yn(tool.auth_required)}`);
  lines.push(`Token cost       ${tool.estimated_tokens == null ? "—" : `~${formatNumber(tool.estimated_tokens)}`}`);
  lines.push(`Tool count       ${dash(tool.tool_count)}`);
  const schema =
    tool.schema_quality_score == null && !tool.schema_quality_grade
      ? "—"
      : `${dash(tool.schema_quality_score)}${tool.schema_quality_grade ? ` (${tool.schema_quality_grade})` : ""}`;
  lines.push(`Schema quality   ${schema}`);
  if (reliability) {
    lines.push(`Reliability      ${paint.grade(reliability.grade)}  (score ${dash(reliability.score)})`);
    lines.push(`Pass rate        ${reliability.pass_rate == null ? "—" : `${reliability.pass_rate}%`}`);
    lines.push(`Latency          median ${dash(reliability.median_latency_ms)} ms  ·  p95 ${dash(reliability.p95_latency_ms)} ms`);
    if (reliability.n_30 != null) lines.push(`n_30             ${reliability.n_30}`);
    lines.push(`Schema stability ${schemaStability(reliability)}`);
    const labels = honestyLabels(reliability);
    if (labels.length) lines.push(`Labels           ${labels.join(", ")}`);
  } else {
    lines.push("Reliability      —");
  }
  if (tool.vibeshipped_url || tool.source_url || tool.page) {
    lines.push(`Page             ${tool.vibeshipped_url || tool.source_url || tool.page}`);
  }
  lines.push("");
  const snippet = tool.install_config || defaultSnippet(tool);
  if (snippet) {
    lines.push(paint.bold("MCP config"));
    lines.push(JSON.stringify(snippet, null, 2));
    lines.push("");
  }
  if (tool.summary) {
    lines.push(paint.dim(tool.summary));
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function defaultSnippet(tool) {
  if (!tool || !tool.url) return null;
  const name = tool.slug || "mcp-server";
  return { mcpServers: { [name]: { type: "http", url: tool.url } } };
}
