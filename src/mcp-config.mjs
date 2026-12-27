import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { CliError } from "./errors.mjs";
import { parseJsonc } from "./jsonc.mjs";

export const PROJECT_CONFIG_CANDIDATES = [".mcp.json", ".cursor/mcp.json", "mcp.json"];

export function claudeDesktopConfigPath({ platform = process.platform, home = homedir(), env = process.env } = {}) {
  if (platform === "darwin") {
    return join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
  }
  if (platform === "win32") {
    const appData = env.APPDATA || join(home, "AppData", "Roaming");
    return join(appData, "Claude", "claude_desktop_config.json");
  }
  const xdg = env.XDG_CONFIG_HOME || join(home, ".config");
  return join(xdg, "Claude", "claude_desktop_config.json");
}

export function discoverMcpConfigs({ cwd = process.cwd(), includeDesktop = true, desktopPath } = {}) {
  const found = [];
  for (const rel of PROJECT_CONFIG_CANDIDATES) {
    const abs = resolve(cwd, rel);
    if (isFile(abs)) found.push({ path: abs, label: rel, kind: "project" });
  }
  if (includeDesktop) {
    const desktop = desktopPath || claudeDesktopConfigPath();
    if (isFile(desktop) && !found.some((f) => f.path === desktop)) {
      found.push({ path: desktop, label: desktop, kind: "desktop" });
    }
  }
  return found;
}

export function resolveConfigPath(input, cwd = process.cwd()) {
  const abs = isAbsolute(input) ? input : resolve(cwd, input);
  if (!existsSync(abs)) throw new CliError(`MCP config not found: ${input}`);
  if (!statSync(abs).isFile()) throw new CliError(`MCP config is not a file: ${input}`);
  return abs;
}

export function readMcpConfigFile(filePath) {
  let text;
  try {
    text = readFileSync(filePath, "utf8");
  } catch (err) {
    throw new CliError(`Could not read MCP config ${filePath}: ${err.message}`);
  }
  let parsed;
  try {
    parsed = parseJsonc(text, filePath);
  } catch (err) {
    throw new CliError(err.message);
  }
  if (parsed == null || (typeof parsed !== "object")) {
    throw new CliError(`${filePath} is not an MCP config (expected a JSON object or array).`);
  }
  return { path: filePath, text, parsed, servers: extractServers(parsed) };
}

export function extractServers(parsed) {
  if (Array.isArray(parsed)) {
    return parsed.map((item, i) => normalizeServerEntry(String(i), item)).filter(Boolean);
  }
  const map =
    (parsed && typeof parsed.mcpServers === "object" && parsed.mcpServers) ||
    (parsed && typeof parsed.servers === "object" && parsed.servers) ||
    null;
  if (!map || Array.isArray(map)) {
    if (parsed && Array.isArray(parsed.servers)) {
      return parsed.servers.map((item, i) => normalizeServerEntry(String(i), item)).filter(Boolean);
    }
    return [];
  }
  return Object.entries(map)
    .map(([name, value]) => normalizeServerEntry(name, value))
    .filter(Boolean);
}

function normalizeServerEntry(name, value) {
  if (typeof value === "string") {
    return { name, url: looksLikeUrl(value) ? value : null, slug: looksLikeUrl(value) ? null : value, raw: value };
  }
  if (!value || typeof value !== "object") return { name, url: null, slug: name, raw: value };
  const url = value.url || value.serverUrl || value.httpUrl || null;
  return {
    name,
    url: typeof url === "string" ? url : null,
    slug: name,
    command: value.command || null,
    raw: value,
  };
}

export function parseServersFlag(value) {
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function looksLikeUrl(value) {
  return /^https?:\/\//i.test(value);
}

function isFile(path) {
  try {
    return existsSync(path) && statSync(path).isFile();
  } catch {
    return false;
  }
}
