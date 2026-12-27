import { UsageError } from "./errors.mjs";
import { DEFAULT_BASE_URL } from "./version.mjs";

const COMMANDS = new Set(["audit", "reliability", "find", "search", "info", "check", "help"]);

const BOOLEAN_FLAGS = new Set([
  "help",
  "version",
  "json",
  "markdown",
  "md",
  "probe",
  "fail-on-cliff",
  "no-auth",
]);

const VALUE_FLAGS = new Set([
  "servers",
  "fail-under",
  "base-url",
  "category",
  "sort",
  "limit",
]);

const ALIASES = {
  h: "help",
  v: "version",
  md: "markdown",
};

export function parseArgs(argv) {
  const flags = {
    help: false,
    version: false,
    json: false,
    markdown: false,
    probe: false,
    failOnCliff: false,
    noAuth: false,
    servers: null,
    failUnder: null,
    baseUrl: DEFAULT_BASE_URL,
    category: null,
    sort: "reliable",
    limit: null,
  };
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith("--") || (arg.startsWith("-") && arg.length === 2 && arg !== "-")) {
      const raw = arg.startsWith("--") ? arg.slice(2) : arg.slice(1);
      const eq = raw.indexOf("=");
      let name = eq === -1 ? raw : raw.slice(0, eq);
      const inline = eq === -1 ? null : raw.slice(eq + 1);
      name = ALIASES[name] || name;

      if (BOOLEAN_FLAGS.has(name) || name === "markdown") {
        if (inline != null) throw new UsageError(`Flag --${name} does not take a value.`);
        if (name === "help") flags.help = true;
        else if (name === "version") flags.version = true;
        else if (name === "json") flags.json = true;
        else if (name === "markdown" || name === "md") flags.markdown = true;
        else if (name === "probe") flags.probe = true;
        else if (name === "fail-on-cliff") flags.failOnCliff = true;
        else if (name === "no-auth") flags.noAuth = true;
        continue;
      }

      if (VALUE_FLAGS.has(name)) {
        const value = inline != null ? inline : argv[++i];
        if (value == null || value === "") throw new UsageError(`Flag --${name} requires a value.`);
        if (name === "servers") flags.servers = value;
        else if (name === "base-url") flags.baseUrl = value.replace(/\/+$/, "");
        else if (name === "category") flags.category = value;
        else if (name === "sort") flags.sort = value;
        else if (name === "limit") flags.limit = parsePositiveInt(value, "--limit");
        else if (name === "fail-under") flags.failUnder = parseScore(value);
        continue;
      }

      throw new UsageError(`Unknown flag: ${arg}`);
    }
    positionals.push(arg);
  }

  let command = positionals[0] || null;
  const rest = command ? positionals.slice(1) : [];

  if (command === "search") command = "find";
  if (command === "check") command = "info";
  if (command && !COMMANDS.has(command) && command !== "find" && command !== "info") {
    throw new UsageError(`Unknown command: ${command}`);
  }

  if (flags.sort && !["reliable", "fastest", "stable"].includes(flags.sort)) {
    throw new UsageError(`--sort must be reliable, fastest, or stable (got ${flags.sort}).`);
  }
  if (flags.json && flags.markdown) {
    throw new UsageError("Use either --json or --markdown, not both.");
  }

  return { command, args: rest, flags };
}

function parsePositiveInt(value, flag) {
  if (!/^[0-9]+$/.test(String(value))) {
    throw new UsageError(`${flag} must be a positive integer, got '${value}'.`);
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new UsageError(`${flag} must be a positive integer, got '${value}'.`);
  }
  return n;
}

function parseScore(value) {
  if (!/^[0-9]+(\.[0-9]+)?$/.test(String(value))) {
    throw new UsageError(`--fail-under must be a number from 0 to 100, got '${value}'.`);
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw new UsageError(`--fail-under must be a number from 0 to 100, got '${value}'.`);
  }
  return n;
}
