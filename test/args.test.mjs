import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseArgs } from "../src/args.mjs";
import { UsageError } from "../src/errors.mjs";

describe("argument parsing", () => {
  it("parses audit flags", () => {
    const parsed = parseArgs([
      "audit",
      ".mcp.json",
      "--probe",
      "--json",
      "--fail-under",
      "70",
      "--fail-on-cliff",
      "--base-url",
      "http://127.0.0.1:9",
    ]);
    assert.equal(parsed.command, "audit");
    assert.deepEqual(parsed.args, [".mcp.json"]);
    assert.equal(parsed.flags.probe, true);
    assert.equal(parsed.flags.json, true);
    assert.equal(parsed.flags.failUnder, 70);
    assert.equal(parsed.flags.failOnCliff, true);
    assert.equal(parsed.flags.baseUrl, "http://127.0.0.1:9");
  });

  it("accepts --md and --markdown", () => {
    assert.equal(parseArgs(["audit", "--md"]).flags.markdown, true);
    assert.equal(parseArgs(["audit", "--markdown"]).flags.markdown, true);
  });

  it("parses --servers and equals syntax", () => {
    const parsed = parseArgs(["audit", "--servers=vibeshipped,https://example.com/mcp", "--fail-under=85"]);
    assert.equal(parsed.flags.servers, "vibeshipped,https://example.com/mcp");
    assert.equal(parsed.flags.failUnder, 85);
  });

  it("maps search/check aliases", () => {
    assert.equal(parseArgs(["search", "postgres"]).command, "find");
    assert.equal(parseArgs(["check", "vibeshipped"]).command, "info");
  });

  it("parses reliability filters", () => {
    const parsed = parseArgs(["reliability", "--category", "AI & agents", "--no-auth", "--sort", "fastest", "--limit", "10"]);
    assert.equal(parsed.flags.category, "AI & agents");
    assert.equal(parsed.flags.noAuth, true);
    assert.equal(parsed.flags.sort, "fastest");
    assert.equal(parsed.flags.limit, 10);
  });

  it("rejects unknown flags and bad values", () => {
    assert.throws(() => parseArgs(["audit", "--nope"]), UsageError);
    assert.throws(() => parseArgs(["reliability", "--sort", "slowest"]), UsageError);
    assert.throws(() => parseArgs(["audit", "--fail-under", "abc"]), UsageError);
    assert.throws(() => parseArgs(["audit", "--json", "--markdown"]), UsageError);
    assert.throws(() => parseArgs(["wat"]), UsageError);
  });

  it("parses help and version", () => {
    assert.equal(parseArgs(["--help"]).flags.help, true);
    assert.equal(parseArgs(["-v"]).flags.version, true);
  });
});
