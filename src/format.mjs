export function dash(value) {
  if (value == null || value === "") return "—";
  return String(value);
}

export function formatNumber(value) {
  if (value == null || value === "") return "—";
  if (typeof value !== "number" || !Number.isFinite(value)) return String(value);
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatPct(value) {
  if (value == null || value === "") return "—";
  return `${value}%`;
}

export function pad(value, width, align = "left") {
  const s = String(value);
  if (s.length >= width) return s;
  const space = " ".repeat(width - s.length);
  return align === "right" ? space + s : s + space;
}

export function renderTable(headers, rows, { aligns } = {}) {
  const widths = headers.map((h, i) =>
    Math.max(String(h).length, ...rows.map((r) => String(r[i] ?? "").length)),
  );
  const alignAt = (i) => (aligns && aligns[i]) || "left";
  const line = (cols) => cols.map((c, i) => pad(c, widths[i], alignAt(i))).join("  ");
  const out = [line(headers), line(widths.map((w) => "-".repeat(w)))];
  for (const row of rows) out.push(line(row.map((c) => (c == null ? "—" : c))));
  return out.join("\n");
}

export function jsonOut(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function yn(value) {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "—";
}

export function serverUrlFromFindResult(item) {
  if (!item || typeof item !== "object") return null;
  if (typeof item.url === "string") return item.url;
  const cfg = item.install_config && item.install_config.mcpServers;
  if (cfg && typeof cfg === "object") {
    for (const entry of Object.values(cfg)) {
      if (entry && typeof entry.url === "string") return entry.url;
    }
  }
  if (item.install && typeof item.install === "object") {
    const cursor = item.install.cursor;
    if (typeof cursor === "string") {
      const m = cursor.match(/https?:\/\/[^\s"]+/);
      if (m) return m[0];
    }
  }
  if (typeof item.install === "string") {
    const m = item.install.match(/https?:\/\/\S+/);
    if (m) return m[0];
  }
  return null;
}

export function isToolCliff(deferred) {
  if (!deferred || typeof deferred !== "object") return false;
  if (deferred.threshold === "cliff") return true;
  const tools = deferred.total_tools;
  const cliffAt = deferred.cliff_at;
  return typeof tools === "number" && typeof cliffAt === "number" && tools > cliffAt;
}

export function isToolCaution(deferred) {
  if (!deferred || typeof deferred !== "object") return false;
  if (deferred.threshold === "caution") return true;
  const tools = deferred.total_tools;
  const cautionAt = deferred.caution_at;
  const cliffAt = deferred.cliff_at;
  return (
    typeof tools === "number" &&
    typeof cautionAt === "number" &&
    tools > cautionAt &&
    !(typeof cliffAt === "number" && tools > cliffAt)
  );
}
