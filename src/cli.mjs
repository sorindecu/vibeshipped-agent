import { parseArgs } from "./args.mjs";
import { colorsEnabled, createPainter } from "./color.mjs";
import { runAudit } from "./commands/audit.mjs";
import { runFind } from "./commands/find.mjs";
import { runInfo } from "./commands/info.mjs";
import { runReliability } from "./commands/reliability.mjs";
import { CliError, UsageError } from "./errors.mjs";
import { helpText } from "./help.mjs";
import { VERSION } from "./version.mjs";

export async function main(argv, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const env = io.env || process.env;
  const cwd = io.cwd || process.cwd();
  const fetchImpl = io.fetchImpl || fetch;
  const paint = createPainter(colorsEnabled({ env, stream: stdout }));

  const ctx = {
    stdout,
    stderr,
    env,
    cwd,
    fetchImpl,
    paint,
    desktopConfigPath: io.desktopConfigPath,
  };

  try {
    const parsed = parseArgs(argv);

    if (parsed.flags.version && !parsed.command) {
      stdout.write(`${VERSION}\n`);
      return 0;
    }
    if (parsed.flags.help || parsed.command === "help" || (!parsed.command && argv.length === 0)) {
      stdout.write(helpText());
      return 0;
    }
    if (!parsed.command) {
      if (parsed.flags.version) {
        stdout.write(`${VERSION}\n`);
        return 0;
      }
      stderr.write("Missing command. Run vibeshipped --help.\n");
      return 2;
    }
    if (parsed.flags.help) {
      stdout.write(helpText());
      return 0;
    }
    if (parsed.flags.version) {
      stdout.write(`${VERSION}\n`);
      return 0;
    }

    if (parsed.command === "audit") return await runAudit(parsed, ctx);
    if (parsed.command === "reliability") return await runReliability(parsed, ctx);
    if (parsed.command === "find") return await runFind(parsed, ctx);
    if (parsed.command === "info") return await runInfo(parsed, ctx);

    throw new UsageError(`Unknown command: ${parsed.command}`);
  } catch (err) {
    const exitCode = err instanceof CliError ? err.exitCode : 1;
    const message = err && err.message ? err.message : String(err);
    stderr.write(`${message}\n`);
    if (err instanceof UsageError) stderr.write("Run vibeshipped --help for usage.\n");
    return exitCode;
  }
}
