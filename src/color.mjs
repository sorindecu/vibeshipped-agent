const CODES = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
};

export function colorsEnabled({ env = process.env, stream = process.stdout } = {}) {
  if (env.NO_COLOR != null && env.NO_COLOR !== "") return false;
  if (env.FORCE_COLOR === "0") return false;
  if (env.FORCE_COLOR && env.FORCE_COLOR !== "0") return true;
  return Boolean(stream && stream.isTTY);
}

export function createPainter(enabled) {
  const wrap = (code, text) => (enabled ? `${code}${text}${CODES.reset}` : String(text));
  return {
    enabled,
    bold: (t) => wrap(CODES.bold, t),
    dim: (t) => wrap(CODES.dim, t),
    red: (t) => wrap(CODES.red, t),
    green: (t) => wrap(CODES.green, t),
    yellow: (t) => wrap(CODES.yellow, t),
    blue: (t) => wrap(CODES.blue, t),
    magenta: (t) => wrap(CODES.magenta, t),
    cyan: (t) => wrap(CODES.cyan, t),
    grade(grade) {
      const g = grade == null ? "n/a" : String(grade);
      if (g === "A") return wrap(CODES.green, g);
      if (g === "B") return wrap(CODES.cyan, g);
      if (g === "C") return wrap(CODES.yellow, g);
      if (g === "D" || g === "F") return wrap(CODES.red, g);
      return wrap(CODES.dim, g);
    },
  };
}
