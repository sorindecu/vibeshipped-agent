import { UsageError } from "../errors.mjs";
import { dash, formatNumber, jsonOut, serverUrlFromFindResult, yn } from "../format.mjs";
import { callMcpTool } from "../mcp-client.mjs";

export async function runFind(parsed, ctx) {
  const { flags, args } = parsed;
  const query = args.join(" ").trim();
  if (!query) throw new UsageError("find requires a query, e.g. vibeshipped find \"query Postgres\".");
  const limit = flags.limit == null ? 3 : flags.limit;
  if (limit > 5) throw new UsageError("--limit for find must be between 1 and 5 (API maximum).");

  const result = await callMcpTool(
    flags.baseUrl,
    "find_tool_for_task",
    { task: query, limit, verbose: true },
    { fetchImpl: ctx.fetchImpl },
  );

  if (flags.json) {
    ctx.stdout.write(jsonOut(result));
    return 0;
  }
  ctx.stdout.write(formatFind(result, query, ctx.paint));
  return 0;
}

export function formatFind(result, query, paint) {
  const lines = [];
  lines.push(paint.bold(`Find: ${query}`));
  if (result.summary) lines.push(paint.dim(result.summary));
  lines.push("");

  const results = Array.isArray(result.results) ? result.results : [];
  if (results.length === 0) {
    lines.push("No matching remote MCP servers.");
    if (result.status) lines.push(`Status: ${result.status}`);
    if (result.note) lines.push(String(result.note));
    lines.push("");
    return `${lines.join("\n")}\n`;
  }

  results.forEach((item, i) => {
    const url = serverUrlFromFindResult(item);
    const rel = item.reliability || {};
    lines.push(paint.bold(`${i + 1}. ${item.name || item.slug || "unnamed"}`));
    if (item.slug) lines.push(`   slug            ${item.slug}`);
    if (item.type) lines.push(`   type            ${item.type}`);
    lines.push(`   URL             ${dash(url)}`);
    lines.push(`   Auth required   ${yn(item.auth_required)}`);
    lines.push(`   Token cost      ${item.estimated_tokens == null ? "—" : `~${formatNumber(item.estimated_tokens)}`}`);
    const schema =
      item.schema_quality_score == null && !item.schema_quality_grade
        ? "—"
        : `${dash(item.schema_quality_score)}${item.schema_quality_grade ? ` (${item.schema_quality_grade})` : ""}`;
    lines.push(`   Schema quality  ${schema}`);
    lines.push(`   Reliability     ${rel.grade ? `${rel.grade}${rel.score != null ? ` (${rel.score})` : ""}` : "—"}`);
    if (item.tool_count != null) lines.push(`   Tools           ${item.tool_count}`);
    if (item.page) lines.push(`   Page            ${item.page}`);
    lines.push("");
  });

  if (result.source_url) lines.push(`Source: ${result.source_url}`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}
