import { CliError } from "./errors.mjs";
import { USER_AGENT } from "./version.mjs";

const DEFAULT_TIMEOUT_MS = 30_000;

export async function request(url, { method = "GET", headers = {}, body, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method,
      headers: {
        "User-Agent": USER_AGENT,
        ...headers,
      },
      body,
      signal: controller.signal,
    });
    const text = await res.text();
    return { res, text, status: res.status, contentType: res.headers.get("content-type") || "" };
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new CliError(`Request timed out after ${timeoutMs}ms: ${url}`);
    }
    const detail = err && err.message ? err.message : String(err);
    throw new CliError(`Network error contacting ${url}: ${detail}`);
  } finally {
    clearTimeout(timer);
  }
}

export function parseJsonBody(text, url) {
  try {
    return JSON.parse(text);
  } catch {
    const snippet = text.trim().slice(0, 180).replace(/\s+/g, " ");
    throw new CliError(`Expected JSON from ${url}${snippet ? `, got: ${snippet}` : "."}`);
  }
}

export function apiErrorMessage(status, text, url) {
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const nested = parsed && parsed.error;
  const message =
    (nested && typeof nested === "object" && nested.message) ||
    (typeof nested === "string" && nested) ||
    (parsed && parsed.message) ||
    (parsed && parsed.summary) ||
    null;
  const hint = nested && typeof nested === "object" ? nested.hint : null;
  const bits = [`HTTP ${status} from ${url}`];
  if (message) bits.push(String(message));
  if (hint) bits.push(String(hint));
  if (!message && text.trim()) bits.push(text.trim().slice(0, 240));
  return bits.join(": ");
}

export async function getJson(url, opts = {}) {
  const { text, status } = await request(url, { ...opts, headers: { Accept: "application/json", ...(opts.headers || {}) } });
  if (status < 200 || status >= 300) throw new CliError(apiErrorMessage(status, text, url));
  return parseJsonBody(text, url);
}

export async function postJson(url, payload, opts = {}) {
  const { text, status, contentType } = await request(url, {
    ...opts,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: opts.accept || "application/json",
      ...(opts.headers || {}),
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  if (status < 200 || status >= 300) throw new CliError(apiErrorMessage(status, text, url));
  if (opts.raw) return { text, contentType, status };
  return parseJsonBody(text, url);
}
