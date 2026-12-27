import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli.mjs";
import {
  SAMPLE_AUDIT,
  SAMPLE_AUDIT_CLIFF,
  SAMPLE_RELIABILITY,
  mcpResult,
  memoryStream,
  sendJson,
  sendText,
  startMockApi,
  tempDir,
  writeJson,
} from "./helpers.mjs";

const bin = join(fileURLToPath(new URL("..", import.meta.url)), "bin", "vibeshipped.mjs");

function runCli(args, { cwd, env } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd: cwd || process.cwd(),
      env: { ...process.env, NO_COLOR: "1", ...(env || {}) },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d;
    });
    child.stderr.on("data", (d) => {
      stderr += d;
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function invoke(args, ctx) {
  const stdout = memoryStream();
  const stderr = memoryStream();
  const code = await main(args, {
    stdout,
    stderr,
    env: { NO_COLOR: "1" },
    cwd: ctx.cwd,
    fetchImpl: ctx.fetchImpl,
    desktopConfigPath: ctx.desktopConfigPath,
  });
  return { code, stdout: stdout.text(), stderr: stderr.text() };
}

describe("CLI help, version, and errors", () => {
  it("prints help and version", async () => {
    const help = await runCli(["--help"]);
    assert.equal(help.code, 0);
    assert.match(help.stdout, /vibeshipped audit/);
    assert.match(help.stdout, /--fail-under/);
    const version = await runCli(["--version"]);
    assert.equal(version.code, 0);
    assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+$/);
  });

  it("exits 2 on unknown commands", async () => {
    const res = await runCli(["explode"]);
    assert.equal(res.code, 2);
    assert.match(res.stderr, /Unknown command/);
  });
});

describe("CLI against mock HTTP APIs", () => {
  let api;
  let mode = "ok";

  before(async () => {
    api = await startMockApi(({ req, res, url, body }) => {
      if (url.pathname === "/api/audit" && req.method === "POST") {
        if (mode === "audit-http-error") {
          sendJson(res, 503, { error: { message: "audit unavailable" } });
          return;
        }
        const payload = mode === "cliff" ? SAMPLE_AUDIT_CLIFF : SAMPLE_AUDIT;
        if (url.searchParams.get("format") === "md") {
          sendText(res, 200, payload.markdown, "text/markdown");
          return;
        }
        sendJson(res, 200, payload);
        return;
      }
      if (url.pathname === "/api/directory/reliability.json") {
        if (mode === "rel-http-error") {
          sendJson(res, 500, { error: { message: "oracle down" } });
          return;
        }
        let servers = SAMPLE_RELIABILITY.servers;
        if (url.searchParams.get("no_auth") === "1") servers = servers.filter((s) => s.no_auth);
        if (url.searchParams.get("category")) {
          servers = servers.filter((s) => s.category === url.searchParams.get("category"));
        }
        sendJson(res, 200, { ...SAMPLE_RELIABILITY, servers });
        return;
      }
      if (url.pathname === "/api/mcp" && req.method === "POST") {
        const rpc = JSON.parse(body);
        const name = rpc.params && rpc.params.name;
        if (name === "find_tool_for_task") {
          sendJson(
            res,
            200,
            mcpResult({
              summary: "Top 1",
              results: [
                {
                  name: "Veto",
                  slug: "veto",
                  auth_required: false,
                  estimated_tokens: 755,
                  schema_quality_score: 93,
                  schema_quality_grade: "A",
                  reliability: { grade: "A", score: 99.9 },
                  install_config: { mcpServers: { veto: { type: "http", url: "https://vetosql.com/mcp" } } },
                  tool_count: 3,
                },
              ],
            }),
          );
          return;
        }
        if (name === "get_tool") {
          const slug = rpc.params.arguments.slug;
          if (slug === "missing") {
            sendJson(res, 200, mcpResult({ summary: "No tool found", error: "not_found" }, { isError: true }));
            return;
          }
          sendJson(
            res,
            200,
            mcpResult({
              name: "Vibe Shipped",
              slug: "vibeshipped",
              url: "https://vibeshipped.io/api/mcp",
              status: "up",
              auth_required: false,
              estimated_tokens: 2744,
              tool_count: 10,
              schema_quality_score: 98,
              schema_quality_grade: "A",
              reliability: { grade: "B", score: 87.7 },
              install_config: { mcpServers: { vibeshipped: { type: "http", url: "https://vibeshipped.io/api/mcp" } } },
            }),
          );
          return;
        }
      }
      sendJson(res, 404, { error: { message: `no mock for ${req.method} ${url.pathname}` } });
    });
  });

  after(async () => {
    await api.close();
  });

  it("audits a discovered .mcp.json and prints live scores", async () => {
    mode = "ok";
    const dir = tempDir();
    writeJson(dir, ".mcp.json", { mcpServers: { vibeshipped: { url: "https://vibeshipped.io/api/mcp" } } });
    const res = await invoke(["audit", "--base-url", api.baseUrl], { cwd: dir, desktopConfigPath: join(dir, "missing.json") });
    assert.equal(res.code, 0, res.stderr);
    assert.match(res.stdout, /95\/100/);
    assert.match(res.stdout, /~2,744/);
    assert.match(res.stdout, /audit\?servers=vibeshipped/);
  });

  it("audits .cursor/mcp.json and claude_desktop_config.json paths", async () => {
    mode = "ok";
    const dir = tempDir();
    writeJson(dir, ".cursor/mcp.json", { mcpServers: { vibeshipped: { url: "https://vibeshipped.io/api/mcp" } } });
    const cursor = await invoke(["audit", ".cursor/mcp.json", "--json", "--base-url", api.baseUrl], { cwd: dir });
    assert.equal(cursor.code, 0, cursor.stderr);
    const json = JSON.parse(cursor.stdout);
    assert.equal(json.deferred_search.score, 95);

    const desktop = writeJson(dir, "claude_desktop_config.json", {
      mcpServers: { vibeshipped: { url: "https://vibeshipped.io/api/mcp" } },
    });
    const desk = await invoke(["audit", "--base-url", api.baseUrl], { cwd: tempDir(), desktopConfigPath: desktop });
    assert.equal(desk.code, 0, desk.stderr);
    assert.match(desk.stdout, /Grade A/);
  });

  it("prints markdown from the audit API", async () => {
    mode = "ok";
    const dir = tempDir();
    writeJson(dir, "mcp.json", { mcpServers: { vibeshipped: { url: "https://vibeshipped.io/api/mcp" } } });
    const res = await invoke(["audit", "--markdown", "--base-url", api.baseUrl], {
      cwd: dir,
      desktopConfigPath: join(dir, "nope.json"),
    });
    assert.equal(res.code, 0, res.stderr);
    assert.match(res.stdout, /Deferred-Search/);
  });

  it("exits 1 when --fail-under is not met", async () => {
    mode = "ok";
    const res = await invoke(["audit", "--servers", "vibeshipped", "--fail-under", "99", "--base-url", api.baseUrl], {
      cwd: tempDir(),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /below --fail-under 99/);
    assert.match(res.stdout, /95\/100/);
  });

  it("passes --fail-under when the live score is high enough", async () => {
    mode = "ok";
    const res = await invoke(["audit", "--servers", "vibeshipped", "--fail-under", "90", "--base-url", api.baseUrl], {
      cwd: tempDir(),
    });
    assert.equal(res.code, 0, res.stderr);
  });

  it("exits 1 on --fail-on-cliff when the API reports a cliff", async () => {
    mode = "cliff";
    const res = await invoke(["audit", "--servers", "vibeshipped", "--fail-on-cliff", "--base-url", api.baseUrl], {
      cwd: tempDir(),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /Tool cliff triggered/);
    mode = "ok";
  });

  it("does not fail --fail-on-cliff when threshold is ok", async () => {
    mode = "ok";
    const res = await invoke(["audit", "--servers", "vibeshipped", "--fail-on-cliff", "--base-url", api.baseUrl], {
      cwd: tempDir(),
    });
    assert.equal(res.code, 0, res.stderr);
  });

  it("surfaces audit API HTTP errors", async () => {
    mode = "audit-http-error";
    const res = await invoke(["audit", "--servers", "vibeshipped", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /HTTP 503/);
    assert.match(res.stderr, /audit unavailable/);
    mode = "ok";
  });

  it("prints a reliability table and slug card", async () => {
    mode = "ok";
    const table = await invoke(["reliability", "--limit", "2", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(table.code, 0, table.stderr);
    assert.match(table.stdout, /energyai/);
    assert.match(table.stdout, /19\/32/);

    const card = await invoke(["reliability", "tiny-sample", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(card.code, 0, card.stderr);
    assert.match(card.stdout, /low-sample/);
    assert.match(card.stdout, /n_30 3/);
  });

  it("prints find and info results", async () => {
    mode = "ok";
    const found = await invoke(["find", "query postgres", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(found.code, 0, found.stderr);
    assert.match(found.stdout, /https:\/\/vetosql.com\/mcp/);
    assert.match(found.stdout, /~755/);

    const info = await invoke(["info", "vibeshipped", "--json", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(info.code, 0, info.stderr);
    const payload = JSON.parse(info.stdout);
    assert.equal(payload.tool.estimated_tokens, 2744);
    assert.equal(payload.reliability.grade, "B");
  });

  it("reports missing info slugs and reliability API errors", async () => {
    mode = "ok";
    const missing = await invoke(["info", "missing", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /No tool found/);

    mode = "rel-http-error";
    const rel = await invoke(["reliability", "--base-url", api.baseUrl], { cwd: tempDir() });
    assert.equal(rel.code, 1);
    assert.match(rel.stderr, /HTTP 500/);
    mode = "ok";
  });

  it("errors when no MCP config is found", async () => {
    const dir = tempDir();
    const res = await invoke(["audit", "--base-url", api.baseUrl], {
      cwd: dir,
      desktopConfigPath: join(dir, "absent.json"),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /No MCP config found/);
  });
});
