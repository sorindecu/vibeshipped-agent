import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPainter } from "../src/color.mjs";
import { formatAuditReport } from "../src/commands/audit.mjs";
import { formatFind } from "../src/commands/find.mjs";
import { formatInfo } from "../src/commands/info.mjs";
import {
  formatReliabilityCard,
  formatReliabilityTable,
  selectReliabilityRows,
} from "../src/commands/reliability.mjs";
import { isToolCliff, renderTable, serverUrlFromFindResult } from "../src/format.mjs";
import { SAMPLE_AUDIT, SAMPLE_AUDIT_CLIFF, SAMPLE_RELIABILITY } from "./helpers.mjs";

const paint = createPainter(false);

describe("table and report formatting", () => {
  it("renders aligned tables", () => {
    const table = renderTable(["#", "Server"], [["1", "energyai"], ["2", "Vibe Shipped"]]);
    assert.match(table, /#  Server/);
    assert.match(table, /1  energyai/);
    assert.match(table, /2  Vibe Shipped/);
  });

  it("prints live audit fields without inventing scores", () => {
    const text = formatAuditReport({ label: ".mcp.json" }, SAMPLE_AUDIT, paint, false);
    assert.match(text, /Deferred-Search Readiness  95\/100  Grade A/);
    assert.match(text, /Estimated context tokens   ~2,744/);
    assert.match(text, /Tool count                 10/);
    assert.match(text, /find_tool_for_task/);
    assert.match(text, /rename `get_tool`/);
    assert.match(text, /https:\/\/vibeshipped.io\/audit\?servers=vibeshipped/);
    assert.doesNotMatch(text, /\x1b\[/);
  });

  it("detects the live tool-cliff threshold", () => {
    assert.equal(isToolCliff(SAMPLE_AUDIT.deferred_search), false);
    assert.equal(isToolCliff(SAMPLE_AUDIT_CLIFF.deferred_search), true);
  });

  it("formats reliability tables and cards from API fields", () => {
    const rows = selectReliabilityRows(SAMPLE_RELIABILITY.servers, { sort: "reliable", limit: 2 });
    const table = formatReliabilityTable(rows, SAMPLE_RELIABILITY, { sort: "reliable", limit: 2 }, paint);
    assert.match(table, /energyai/);
    assert.match(table, /100%/);
    assert.match(table, /19\/32/);
    const card = formatReliabilityCard(SAMPLE_RELIABILITY.servers[2], SAMPLE_RELIABILITY, paint);
    assert.match(card, /low-sample/);
    assert.match(card, /grade_basis=reachability_latency/);
    assert.match(card, /n_30 3/);
    assert.match(card, /unmeasured/);
  });

  it("sorts reliability by fastest and stable using API numbers", () => {
    const fastest = selectReliabilityRows(SAMPLE_RELIABILITY.servers, { sort: "fastest", limit: 3 });
    assert.equal(fastest[0].slug, "energyai");
    const stable = selectReliabilityRows(SAMPLE_RELIABILITY.servers, { sort: "stable", limit: 3 });
    assert.equal(stable[0].slug, "energyai");
    assert.equal(stable[1].slug, "vibeshipped");
  });

  it("formats find and info cards from live-shaped fields", () => {
    const findText = formatFind(
      {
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
            install_config: { mcpServers: { veto: { url: "https://vetosql.com/mcp" } } },
            tool_count: 3,
            page: "https://vibeshipped.io/directory/mcp-servers/veto",
          },
        ],
      },
      "query postgres",
      paint,
    );
    assert.match(findText, /https:\/\/vetosql.com\/mcp/);
    assert.match(findText, /~755/);
    assert.match(findText, /93 \(A\)/);
    assert.match(findText, /Reliability     A \(99.9\)/);

    const infoText = formatInfo(
      {
        name: "Vibe Shipped",
        slug: "vibeshipped",
        url: "https://vibeshipped.io/api/mcp",
        status: "up",
        auth_required: false,
        estimated_tokens: 2744,
        tool_count: 10,
        schema_quality_score: 98,
        schema_quality_grade: "A",
        install_config: { mcpServers: { vibeshipped: { type: "http", url: "https://vibeshipped.io/api/mcp" } } },
      },
      SAMPLE_RELIABILITY.servers[1],
      paint,
    );
    assert.match(infoText, /https:\/\/vibeshipped.io\/api\/mcp/);
    assert.match(infoText, /~2,744/);
    assert.match(infoText, /Grade|Reliability/);
    assert.equal(serverUrlFromFindResult({ install: "claude mcp add --transport http x https://x.example/mcp" }), "https://x.example/mcp");
  });
});
