/**
 * Strip JSONC comments and trailing commas outside strings.
 * Matches the tolerance used by the existing MCP audit GitHub Action.
 */
export function stripJsonc(input) {
  const s = String(input);
  let out = "";
  let i = 0;
  let inString = false;
  let pendingComma = false;

  while (i < s.length) {
    const c = s[i];
    const d = s[i + 1];

    if (inString) {
      out += c;
      if (c === "\\") {
        if (d != null) out += d;
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i += 1;
      continue;
    }

    if (c === "/" && d === "/") {
      i += 2;
      while (i < s.length && s[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && d === "*") {
      i += 2;
      while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (c === ",") {
      pendingComma = true;
      i += 1;
      continue;
    }
    if (c === "}" || c === "]") {
      pendingComma = false;
      out += c;
      i += 1;
      continue;
    }
    if (pendingComma) {
      if (/\s/.test(c)) {
        out += c;
        i += 1;
        continue;
      }
      out += ",";
      pendingComma = false;
    }
    if (c === '"') inString = true;
    out += c;
    i += 1;
  }

  if (pendingComma) out += ",";
  return out;
}

export function parseJsonc(text, label = "JSON") {
  const stripped = stripJsonc(text);
  try {
    return JSON.parse(stripped);
  } catch (err) {
    const error = new Error(`${label} is not valid JSON${err && err.message ? `: ${err.message}` : ""}`);
    error.cause = err;
    throw error;
  }
}
