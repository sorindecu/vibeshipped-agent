import { CliError } from "./errors.mjs";
import { parseJsonBody, request } from "./http.mjs";

export async function callMcpTool(baseUrl, name, args, { fetchImpl = fetch, timeoutMs = 30_000 } = {}) {
  const url = `${baseUrl.replace(/\/+$/, "")}/api/mcp`;
  const payload = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  };
  const { text, status, contentType } = await request(url, {
    method: "POST",
    timeoutMs,
    fetchImpl,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(payload),
  });
  if (status < 200 || status >= 300) {
    throw new CliError(`MCP ${name} failed (HTTP ${status}) at ${url}: ${text.trim().slice(0, 240)}`);
  }
  const rpc = decodeMcpBody(text, contentType, url);
  if (rpc.error) {
    const msg = rpc.error.message || JSON.stringify(rpc.error);
    throw new CliError(`MCP ${name} error: ${msg}`);
  }
  const result = rpc.result || {};
  const structured = result.structuredContent;
  if (structured && typeof structured === "object") {
    if (result.isError || structured.error) {
      throw new CliError(structured.summary || structured.error || `MCP ${name} returned an error.`);
    }
    return structured;
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((c) => c && c.type === "text" && typeof c.text === "string")
    : null;
  if (textBlock) {
    try {
      const parsed = JSON.parse(textBlock.text);
      if (parsed && (result.isError || parsed.error)) {
        throw new CliError(parsed.summary || parsed.error || `MCP ${name} returned an error.`);
      }
      return parsed;
    } catch (err) {
      if (err instanceof CliError) throw err;
      return { summary: textBlock.text };
    }
  }
  throw new CliError(`MCP ${name} returned an unexpected response from ${url}.`);
}

export function decodeMcpBody(text, contentType, url) {
  const trimmed = text.trim();
  if (!trimmed) throw new CliError(`Empty MCP response from ${url}`);
  if (contentType.includes("text/event-stream") || trimmed.startsWith("event:") || trimmed.startsWith("data:")) {
    const dataLines = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    const data = dataLines.join("\n");
    if (!data) throw new CliError(`MCP event stream from ${url} had no data.`);
    return parseJsonBody(data, url);
  }
  return parseJsonBody(trimmed, url);
}
