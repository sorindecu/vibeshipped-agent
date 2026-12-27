import { CliError } from "../errors.mjs";
import {
  dash,
  formatNumber,
  isToolCaution,
  isToolCliff,
  jsonOut,
  renderTable,
} from "../format.mjs";
import { postJson } from "../http.mjs";
import {
  discoverMcpConfigs,
  parseServersFlag,
  readMcpConfigFile,
  resolveConfigPath,
} from "../mcp-config.mjs";

export async function runAudit(parsed, ctx) {
  const { flags, args } = parsed;
  const jobs = await resolveAuditJobs(parsed, ctx);
  const reports = [];

  for (const job of jobs) {
    const report = await fetchAudit(job, flags, ctx);
    reports.push({ job, report });
  }

  let output = "";
  if (flags.json) {
    output = jsonOut(reports.length === 1 ? reports[0].report : reports.map((r) => ({ source: r.job.label, ...r.report })));
  } else if (flags.markdown) {
    output = reports
      .map(({ job, report }) => {
        const md = typeof report.markdown === "string" ? report.markdown : "";
        if (!md) throw new CliError(`Audit API response for ${job.label} did not include markdown.`);
        return reports.length > 1 ? `# ${job.label}\n\n${md}` : md;
      })
      .join("\n\n");
    if (!output.endsWith("\n")) output += "\n";
  } else {
    output = reports.map(({ job, report }) => formatAuditReport(job, report, ctx.paint, reports.length > 1)).join("\n");
  }

  ctx.stdout.write(output);

  let exitCode = 0;
  for (const { job, report } of reports) {
    const ds = report.deferred_search || {};
    if (flags.failUnder != null) {
      const score = ds.score;
      if (typeof score !== "number") {
        ctx.stderr.write(`Deferred-Search Readiness score missing for ${job.label}; --fail-under ${flags.failUnder} cannot pass.\n`);
        exitCode = 1;
      } else if (score < flags.failUnder) {
        ctx.stderr.write(`Deferred-Search Readiness ${score} is below --fail-under ${flags.failUnder} (${job.label}).\n`);
        exitCode = 1;
      }
    }
    if (flags.failOnCliff && isToolCliff(ds)) {
      ctx.stderr.write(`Tool cliff triggered for ${job.label} (threshold: ${dash(ds.threshold)}, tools: ${dash(ds.total_tools)}, cliff_at: ${dash(ds.cliff_at)}).\n`);
      exitCode = 1;
    }
  }
  return exitCode;
}

async function resolveAuditJobs(parsed, ctx) {
  const { flags, args } = parsed;
  if (flags.servers) {
    const servers = parseServersFlag(flags.servers);
    if (servers.length === 0) throw new CliError("--servers must list at least one slug or URL.");
    return [{ label: `--servers ${servers.join(",")}`, body: servers, source: "servers" }];
  }
  if (args[0]) {
    const path = resolveConfigPath(args[0], ctx.cwd);
    const cfg = readMcpConfigFile(path);
    return [{ label: path, body: cfg.parsed, source: "file", path }];
  }
  const found = discoverMcpConfigs({
    cwd: ctx.cwd,
    includeDesktop: true,
    desktopPath: ctx.desktopConfigPath,
  });
  if (found.length === 0) {
    throw new CliError(
      "No MCP config found. Looked for .mcp.json, .cursor/mcp.json, mcp.json, and the OS-standard claude_desktop_config.json. Pass a path or --servers.",
    );
  }
  return found.map((f) => {
    const cfg = readMcpConfigFile(f.path);
    return { label: f.label, body: cfg.parsed, source: "file", path: f.path };
  });
}

async function fetchAudit(job, flags, ctx) {
  const params = new URLSearchParams();
  params.set("format", flags.markdown ? "md" : "json");
  if (flags.probe) params.set("probe", "1");
  const url = `${flags.baseUrl}/api/audit?${params.toString()}`;
  if (flags.markdown) {
    const { text } = await postJson(url, job.body, {
      fetchImpl: ctx.fetchImpl,
      accept: "text/markdown",
      raw: true,
      timeoutMs: flags.probe ? 60_000 : 30_000,
    });
    // Keep a JSON copy for --fail-under / --fail-on-cliff by also requesting JSON.
    const jsonUrl = `${flags.baseUrl}/api/audit?format=json${flags.probe ? "&probe=1" : ""}`;
    const report = await postJson(jsonUrl, job.body, {
      fetchImpl: ctx.fetchImpl,
      timeoutMs: flags.probe ? 60_000 : 30_000,
    });
    report.markdown = text;
    return report;
  }
  return postJson(url, job.body, {
    fetchImpl: ctx.fetchImpl,
    timeoutMs: flags.probe ? 60_000 : 30_000,
  });
}

export function formatAuditReport(job, report, paint, showSource) {
  const ds = report.deferred_search || {};
  const totals = report.totals || {};
  const lines = [];
  if (showSource) lines.push(paint.bold(`Source: ${job.label}`));
  lines.push(paint.bold("Vibe Shipped MCP Audit"));
  lines.push("");
  lines.push(
    `Deferred-Search Readiness  ${formatScore(ds.score)}/100  Grade ${paint.grade(ds.grade)}`,
  );
  lines.push(`Context-Tax grade          ${paint.grade(report.grade)}`);
  lines.push(`Estimated context tokens   ${formatMaybeTokens(totals.total_estimated_tokens, ds.eager_tokens_are_lower_bound)}`);
  lines.push(`Tool count                 ${dash(ds.total_tools ?? totals.total_tools)}`);
  lines.push(`Threshold                  ${formatThreshold(ds, paint)}`);
  if (ds.caution_at != null || ds.cliff_at != null) {
    lines.push(`Tool cliffs                caution above ${dash(ds.caution_at)}, cliff above ${dash(ds.cliff_at)}`);
  }
  lines.push(`Matched / measured         ${dash(totals.matched_count)}/${dash(totals.input_count)} matched, ${dash(totals.measured_count)} measured`);
  lines.push("");

  if (Array.isArray(ds.flags) && ds.flags.length) {
    lines.push(paint.bold("Flags"));
    for (const flag of ds.flags) lines.push(`  - ${flag}`);
    lines.push("");
  }

  const generic = collectGeneric(report);
  const collisions = Array.isArray(ds.collisions) ? ds.collisions : [];
  if (generic.length || collisions.length || ds.generic_tool_count) {
    lines.push(paint.bold("Generic / collision"));
    lines.push(`  Generic tool names: ${dash(ds.generic_tool_count)}`);
    if (generic.length) lines.push(`  ${generic.join(", ")}`);
    lines.push(`  Cross-server collisions: ${collisions.length}`);
    for (const c of collisions) lines.push(`  - ${typeof c === "string" ? c : JSON.stringify(c)}`);
    lines.push("");
  }

  const always = Array.isArray(ds.always_load_candidates) ? ds.always_load_candidates : [];
  if (always.length) {
    lines.push(paint.bold("anthropic/alwaysLoad candidates"));
    for (const c of always) {
      const who = c.server || c.slug || "";
      lines.push(`  - ${who ? `${who}: ` : ""}${c.name}${c.reason ? ` — ${c.reason}` : ""}`);
    }
    lines.push("");
  }

  const recs = flattenRecommendations(ds.recommendations);
  if (recs.length) {
    lines.push(paint.bold("Fixes"));
    for (const rec of recs) lines.push(`  - ${rec}`);
    lines.push("");
  }

  const servers = Array.isArray(report.servers) ? report.servers : [];
  if (servers.length) {
    lines.push(paint.bold("Servers"));
    const rows = servers.map((s) => [
      s.name || s.slug || s.input || "—",
      serverStatus(s),
      s.estimated_tokens == null ? "—" : formatNumber(s.estimated_tokens),
      dash(s.tool_count),
      s.deferred_search ? `${dash(s.deferred_search.score)} ${dash(s.deferred_search.grade)}` : "—",
      s.auth_required === true ? "auth" : s.auth_required === false ? "open" : "—",
    ]);
    lines.push(renderTable(["Server", "Status", "Tokens", "Tools", "DS", "Auth"], rows, { aligns: ["left", "left", "right", "right", "left", "left"] }));
    lines.push("");
  }

  if (report.summary) {
    lines.push(paint.dim(report.summary));
    lines.push("");
  }

  const share = report.share && (report.share.url || report.share.path);
  if (share) {
    lines.push(`Share: ${report.share.url || share}`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function serverStatus(server) {
  if (server.live_probe) {
    const probe = server.probe_status || server.status || "probed";
    return server.matched ? probe : `probe ${probe}`;
  }
  if (server.matched === false) return "unmatched";
  return dash(server.status);
}

function formatScore(score) {
  return typeof score === "number" ? String(score) : "n/a";
}

function formatMaybeTokens(value, lowerBound) {
  if (value == null) return "n/a";
  const n = `~${formatNumber(value)}`;
  return lowerBound ? `${n} (lower bound)` : n;
}

function formatThreshold(ds, paint) {
  const t = ds.threshold || "unknown";
  if (isToolCliff(ds)) return paint.red(`${t}  CLIFF`);
  if (isToolCaution(ds)) return paint.yellow(`${t}  CAUTION`);
  return t;
}

function collectGeneric(report) {
  const names = [];
  for (const s of report.servers || []) {
    const list = s && s.deferred_search && s.deferred_search.generic_tool_names;
    if (Array.isArray(list)) {
      for (const n of list) names.push(s.slug || s.name ? `${s.slug || s.name}:${n}` : n);
    }
  }
  return names;
}

function flattenRecommendations(recs) {
  if (!recs) return [];
  if (Array.isArray(recs)) return recs.map(String);
  const out = [];
  for (const key of ["naming", "instructions", "always_load", "swaps"]) {
    if (Array.isArray(recs[key])) out.push(...recs[key].map(String));
  }
  return out;
}
