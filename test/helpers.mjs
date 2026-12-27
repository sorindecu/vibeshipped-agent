import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";

export function memoryStream() {
  const chunks = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(Buffer.from(chunk));
      cb();
    },
  });
  stream.isTTY = false;
  stream.text = () => Buffer.concat(chunks).toString("utf8");
  return stream;
}

export function tempDir(prefix = "vibeshipped-") {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function writeJson(dir, rel, value) {
  const path = join(dir, rel);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`);
  return path;
}

export const SAMPLE_AUDIT = {
  summary: "1 of 1 configured server(s) matched Vibe Shipped; 1 measured, together ~2,744 context tokens for tools/list (10 tools). Context-budget grade A. Deferred-Search Readiness 95/100 (A); 10 tools, threshold ok.",
  grade: "A",
  totals: {
    input_count: 1,
    matched_count: 1,
    unmatched_count: 0,
    measured_count: 1,
    total_estimated_tokens: 2744,
    total_tools: 10,
    auth_required_count: 0,
    failing_count: 0,
    schema_drifted_count: 0,
    live_probed_count: 0,
  },
  servers: [
    {
      input: "vibeshipped",
      matched: true,
      slug: "vibeshipped",
      name: "Vibe Shipped",
      url: "https://vibeshipped.io/api/mcp",
      status: "up",
      auth_required: false,
      tool_count: 10,
      estimated_tokens: 2744,
      deferred_search: {
        score: 95,
        grade: "A",
        generic_tool_names: ["get_tool"],
        generic_tool_count: 1,
      },
    },
  ],
  deferred_search: {
    score: 95,
    grade: "A",
    total_tools: 10,
    threshold: "ok",
    caution_at: 30,
    cliff_at: 50,
    eager_tokens: 2744,
    eager_tokens_are_lower_bound: false,
    generic_tool_count: 1,
    collisions: [],
    always_load_candidates: [
      { server: "Vibe Shipped", slug: "vibeshipped", name: "find_tool_for_task", reason: "Primary tool candidate" },
    ],
    flags: ["1 generic/ambiguous tool names across the stack"],
    recommendations: {
      naming: ["Vibe Shipped: rename `get_tool` to `vibeshipped_get_tool`"],
      instructions: [],
      always_load: ["Vibe Shipped: mark `find_tool_for_task` with _meta[\"anthropic/alwaysLoad\"]=true"],
      swaps: [],
    },
  },
  share: {
    path: "/audit?servers=vibeshipped",
    url: "https://vibeshipped.io/audit?servers=vibeshipped",
    query: "servers=vibeshipped",
  },
  markdown: "# Deferred-Search & MCP Readiness Audit\n\nScore: 95/100\n",
};

export const SAMPLE_AUDIT_CLIFF = {
  ...SAMPLE_AUDIT,
  deferred_search: {
    ...SAMPLE_AUDIT.deferred_search,
    score: 40,
    grade: "D",
    total_tools: 62,
    threshold: "cliff",
  },
  totals: { ...SAMPLE_AUDIT.totals, total_tools: 62 },
};

export const SAMPLE_RELIABILITY = {
  title: "MCP Reliability",
  page: "https://vibeshipped.io/directory/reliability",
  generated_at: "2026-12-27T04:27:40.109Z",
  filters: { category: null, limit: null, no_auth: false },
  summary: { listed: 2, measured: 2 },
  servers: [
    {
      rank: 1,
      slug: "energyai",
      name: "energyai",
      category: "AI & agents",
      page: "https://vibeshipped.io/directory/mcp-servers/energyai",
      latest_status: "up",
      auth_gated: false,
      no_auth: true,
      n: 61,
      pass: 61,
      pass_rate: 100,
      open_uptime: 100,
      n_30: 30,
      pass_rate_30: 100,
      median_latency_ms: 19,
      p95_latency_ms: 32,
      schema_measured: true,
      schema_changes: 0,
      days_unchanged: 5,
      score: 100,
      grade: "A",
      grade_basis: "full",
      low_sample: false,
      unmeasured: false,
      history: [],
    },
    {
      rank: 740,
      slug: "vibeshipped",
      name: "Vibe Shipped",
      category: "AI & agents",
      page: "https://vibeshipped.io/directory/mcp-servers/vibeshipped",
      latest_status: "up",
      auth_gated: false,
      no_auth: true,
      n: 61,
      pass: 61,
      pass_rate: 100,
      open_uptime: 100,
      n_30: 30,
      pass_rate_30: 100,
      median_latency_ms: 323,
      p95_latency_ms: 437,
      schema_measured: true,
      schema_changes: 2,
      days_unchanged: 1,
      score: 87.7,
      grade: "B",
      grade_basis: "full",
      low_sample: false,
      unmeasured: false,
      history: [],
    },
    {
      rank: 800,
      slug: "tiny-sample",
      name: "Tiny Sample",
      category: "Other",
      latest_status: "up",
      auth_gated: false,
      no_auth: true,
      n: 3,
      pass: 3,
      pass_rate: 100,
      open_uptime: 100,
      n_30: 3,
      pass_rate_30: 100,
      median_latency_ms: 80,
      p95_latency_ms: 90,
      schema_measured: false,
      schema_changes: null,
      days_unchanged: null,
      score: 70,
      grade: "C",
      grade_basis: "reachability_latency",
      low_sample: true,
      unmeasured: false,
      history: [],
    },
  ],
};

export function mcpResult(structured, { isError = false } = {}) {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      content: [{ type: "text", text: JSON.stringify(structured) }],
      structuredContent: structured,
      ...(isError ? { isError: true } : {}),
    },
  };
}

export async function startMockApi(handler) {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url, "http://127.0.0.1");
    try {
      await handler({ req, res, url, body });
    } catch (err) {
      res.statusCode = 500;
      res.end(String(err && err.message ? err.message : err));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

export function sendJson(res, status, payload) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(text);
}

export function sendText(res, status, text, type = "text/plain") {
  res.statusCode = status;
  res.setHeader("Content-Type", type);
  res.end(text);
}
