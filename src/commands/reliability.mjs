import { CliError } from "../errors.mjs";
import { dash, formatPct, jsonOut, renderTable } from "../format.mjs";
import { getJson } from "../http.mjs";

export async function runReliability(parsed, ctx) {
  const { flags, args } = parsed;
  const slug = args[0] || null;
  const data = await fetchReliability(flags, ctx);

  if (slug) {
    const server = findServer(data.servers, slug);
    if (!server) throw new CliError(`No reliability record for slug '${slug}'.`);
    if (flags.json) {
      ctx.stdout.write(jsonOut(server));
    } else {
      ctx.stdout.write(formatReliabilityCard(server, data, ctx.paint));
    }
    return 0;
  }

  const rows = selectReliabilityRows(data.servers || [], flags);
  if (flags.json) {
    ctx.stdout.write(jsonOut({ generated_at: data.generated_at, page: data.page, filters: data.filters, summary: data.summary, servers: rows }));
    return 0;
  }
  ctx.stdout.write(formatReliabilityTable(rows, data, flags, ctx.paint));
  return 0;
}

async function fetchReliability(flags, ctx) {
  const params = new URLSearchParams();
  if (flags.category) params.set("category", flags.category);
  if (flags.noAuth) params.set("no_auth", "1");
  const qs = params.toString();
  const url = `${flags.baseUrl}/api/directory/reliability.json${qs ? `?${qs}` : ""}`;
  const data = await getJson(url, { fetchImpl: ctx.fetchImpl, timeoutMs: 60_000 });
  if (!data || !Array.isArray(data.servers)) {
    throw new CliError(`Reliability API at ${url} did not return a servers array.`);
  }
  return data;
}

export function selectReliabilityRows(servers, flags) {
  const sorted = sortReliability(servers, flags.sort || "reliable");
  const limit = flags.limit == null ? 15 : flags.limit;
  return sorted.slice(0, limit);
}

export function sortReliability(servers, mode) {
  const copy = servers.slice();
  if (mode === "fastest") {
    copy.sort((a, b) => cmpNullable(a.median_latency_ms, b.median_latency_ms, "asc") || cmpNullable(a.rank, b.rank, "asc"));
  } else if (mode === "stable") {
    copy.sort((a, b) => {
      const aMeasured = a.schema_measured === true && a.schema_changes != null;
      const bMeasured = b.schema_measured === true && b.schema_changes != null;
      if (aMeasured !== bMeasured) return aMeasured ? -1 : 1;
      return (
        cmpNullable(a.schema_changes, b.schema_changes, "asc") ||
        cmpNullable(a.days_unchanged, b.days_unchanged, "desc") ||
        cmpNullable(a.rank, b.rank, "asc")
      );
    });
  } else {
    copy.sort((a, b) => cmpNullable(a.rank, b.rank, "asc") || cmpNullable(a.score, b.score, "desc"));
  }
  return copy;
}

function cmpNullable(a, b, dir) {
  const aMissing = a == null;
  const bMissing = b == null;
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  if (a === b) return 0;
  const d = a < b ? -1 : 1;
  return dir === "desc" ? -d : d;
}

function findServer(servers, slug) {
  const needle = String(slug).toLowerCase();
  return (servers || []).find((s) => String(s.slug || "").toLowerCase() === needle) || null;
}

export function formatReliabilityTable(rows, data, flags, paint) {
  const lines = [];
  lines.push(paint.bold("MCP Reliability & Latency"));
  if (data.generated_at) lines.push(paint.dim(`Generated ${data.generated_at}`));
  const bits = [];
  if (flags.category) bits.push(`category=${flags.category}`);
  if (flags.noAuth) bits.push("no-auth");
  bits.push(`sort=${flags.sort || "reliable"}`);
  bits.push(`limit=${flags.limit == null ? 15 : flags.limit}`);
  lines.push(paint.dim(bits.join("  ")));
  lines.push("");

  const tableRows = rows.map((s, i) => [
    String(i + 1),
    s.name || s.slug,
    s.grade == null ? "n/a" : s.grade,
    s.pass_rate == null ? "—" : formatPct(s.pass_rate),
    `${dash(s.median_latency_ms)}/${dash(s.p95_latency_ms)}`,
    dash(s.n),
    schemaStability(s),
  ]);
  lines.push(
    renderTable(
      ["#", "Server", "Grade", "Pass", "Med/p95 ms", "n", "Schema"],
      tableRows,
      { aligns: ["right", "left", "left", "right", "right", "right", "left"] },
    ),
  );
  lines.push("");
  if (data.page) lines.push(`Source: ${data.page}`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}

export function formatReliabilityCard(server, data, paint) {
  const lines = [];
  lines.push(paint.bold(`${server.name || server.slug}`));
  lines.push(`${server.slug}  ·  ${dash(server.category)}`);
  lines.push("");
  lines.push(`Grade            ${paint.grade(server.grade)}  (score ${dash(server.score)})`);
  lines.push(`Pass rate        ${server.pass_rate == null ? "—" : formatPct(server.pass_rate)}  (${dash(server.pass)}/${dash(server.n)})`);
  lines.push(`Open uptime      ${server.open_uptime == null ? "—" : formatPct(server.open_uptime)}`);
  lines.push(`Latency          median ${dash(server.median_latency_ms)} ms  ·  p95 ${dash(server.p95_latency_ms)} ms`);
  lines.push(`30-day window    n_30 ${dash(server.n_30)}  ·  pass_rate_30 ${server.pass_rate_30 == null ? "—" : formatPct(server.pass_rate_30)}`);
  lines.push(`Schema changes   ${schemaStability(server)}`);
  lines.push(`Latest status    ${dash(server.latest_status)}`);
  const labels = honestyLabels(server);
  if (labels.length) lines.push(`Labels           ${labels.join(", ")}`);
  if (server.page) lines.push(`Page             ${server.page}`);
  if (data && data.page) lines.push(`Oracle           ${data.page}`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}

export function schemaStability(server) {
  if (server.unmeasured) return "unmeasured";
  if (server.schema_measured === false || server.schema_changes == null) return "unmeasured";
  const changes = `${server.schema_changes} change${server.schema_changes === 1 ? "" : "s"}`;
  if (server.days_unchanged != null) return `${changes}, ${server.days_unchanged}d unchanged`;
  return changes;
}

export function honestyLabels(server) {
  const labels = [];
  if (server.low_sample) labels.push("low-sample");
  if (server.unmeasured) labels.push("unmeasured");
  if (server.auth_gated) labels.push("auth-gated");
  if (server.grade_basis && server.grade_basis !== "full") labels.push(`grade_basis=${server.grade_basis}`);
  return labels;
}
