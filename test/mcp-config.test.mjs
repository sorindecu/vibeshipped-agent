import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { stripJsonc, parseJsonc } from "../src/jsonc.mjs";
import {
  claudeDesktopConfigPath,
  discoverMcpConfigs,
  extractServers,
  readMcpConfigFile,
} from "../src/mcp-config.mjs";
import { tempDir, writeJson } from "./helpers.mjs";

describe("JSONC parsing", () => {
  it("strips comments and trailing commas outside strings", () => {
    const raw = `{
      // cursor comment
      "mcpServers": {
        "vibeshipped": { "url": "https://vibeshipped.io/api/mcp" },
      },
    }`;
    const parsed = parseJsonc(raw);
    assert.equal(parsed.mcpServers.vibeshipped.url, "https://vibeshipped.io/api/mcp");
    assert.equal(stripJsonc('{"a":"keep,comma"}').includes("keep,comma"), true);
  });
});

describe("MCP config discovery and parsing", () => {
  it("discovers .mcp.json, .cursor/mcp.json, and mcp.json", () => {
    const dir = tempDir();
    writeJson(dir, ".mcp.json", { mcpServers: { a: { url: "https://a.example/mcp" } } });
    writeJson(dir, ".cursor/mcp.json", { mcpServers: { b: { url: "https://b.example/mcp" } } });
    writeJson(dir, "mcp.json", { mcpServers: { c: { url: "https://c.example/mcp" } } });
    const found = discoverMcpConfigs({ cwd: dir, includeDesktop: false });
    assert.deepEqual(
      found.map((f) => f.label),
      [".mcp.json", ".cursor/mcp.json", "mcp.json"],
    );
  });

  it("discovers claude_desktop_config.json when provided", () => {
    const dir = tempDir();
    const desktop = writeJson(dir, "claude_desktop_config.json", {
      mcpServers: { desktop: { url: "https://desktop.example/mcp" } },
    });
    const found = discoverMcpConfigs({ cwd: dir, includeDesktop: true, desktopPath: desktop });
    assert.equal(found.length, 1);
    assert.equal(found[0].kind, "desktop");
    const cfg = readMcpConfigFile(desktop);
    assert.equal(cfg.servers[0].name, "desktop");
    assert.equal(cfg.servers[0].url, "https://desktop.example/mcp");
  });

  it("parses VS Code servers maps and JSONC .cursor/mcp.json", () => {
    const dir = tempDir();
    const cursor = writeJson(
      dir,
      join(".cursor", "mcp.json"),
      `{
        // workspace
        "mcpServers": {
          "vibeshipped": { "url": "https://vibeshipped.io/api/mcp" },
        }
      }`,
    );
    const cfg = readMcpConfigFile(cursor);
    assert.equal(cfg.parsed.mcpServers.vibeshipped.url, "https://vibeshipped.io/api/mcp");

    const vscode = extractServers({ servers: { vibeshipped: { type: "http", url: "https://vibeshipped.io/api/mcp" } } });
    assert.equal(vscode[0].url, "https://vibeshipped.io/api/mcp");
  });

  it("returns OS-standard Claude desktop paths", () => {
    assert.match(
      claudeDesktopConfigPath({ platform: "linux", home: "/home/me", env: {} }),
      /\/home\/me\/\.config\/Claude\/claude_desktop_config\.json$/,
    );
    assert.match(
      claudeDesktopConfigPath({ platform: "darwin", home: "/Users/me", env: {} }),
      /Library\/Application Support\/Claude\/claude_desktop_config\.json$/,
    );
    assert.match(
      claudeDesktopConfigPath({ platform: "win32", home: "C:\\\\Users\\\\me", env: { APPDATA: "C:\\\\Users\\\\me\\\\AppData\\\\Roaming" } }),
      /Claude[\\/]claude_desktop_config\.json$/,
    );
  });
});
