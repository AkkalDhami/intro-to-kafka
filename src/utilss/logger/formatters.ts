import {
  LogEntry,
  ResolvedLoggerOptions,
  TimestampFormat,
  LevelFormat
} from "./types";
import { COLORS, LEVEL_COLORS, ICONS, colorizeValue, RESET } from "./colors";

//* Timestamp

export function formatTimestamp(date: Date, format: TimestampFormat): string {
  switch (format) {
    case "iso":
      return date.toISOString();
    case "locale":
      return date.toLocaleString();
    case "time":
      return date.toTimeString().split(" ")[0];
    case "unix":
      return String(Math.floor(date.getTime() / 1000));
    case "unixms":
      return String(date.getTime());
    case "short": {
      const p = (n: number) => String(n).padStart(2, "0");
      const ms = String(date.getMilliseconds()).padStart(3, "0");
      return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}.${ms}`;
    }
    default:
      return date.toISOString();
  }
}

//* Level label

const SHORT_LEVELS: Record<string, string> = {
  trace: "TRC",
  debug: "DBG",
  info: "INF",
  warn: "WRN",
  error: "ERR",
  fatal: "FTL"
};

export function formatLevel(level: string, format: LevelFormat): string {
  switch (format) {
    case "upper":
      return level.toUpperCase().padEnd(5);
    case "lower":
      return level.padEnd(5);
    case "short":
      return SHORT_LEVELS[level] ?? level.toUpperCase();
    case "icon":
      return `${ICONS[level] ?? "?"} ${level.toUpperCase().padEnd(5)}`;
    default:
      return level.toUpperCase().padEnd(5);
  }
}

//* Error formatting

export function formatError(
  err: Record<string, unknown>,
  colorize: boolean
): string {
  const lines: string[] = [];
  const errType = (err["type"] as string) || "Error";
  const msg = (err["message"] as string) || "";

  if (colorize) {
    lines.push(
      `${COLORS.brightRed}${COLORS.bold}${errType}${RESET}${COLORS.red}: ${msg}${RESET}`
    );
  } else {
    lines.push(`${errType}: ${msg}`);
  }

  if (typeof err["stack"] === "string") {
    const frames = err["stack"]
      .split("\n")
      .slice(1)
      .map(f => f.trim())
      .filter(Boolean);
    frames.slice(0, 8).forEach(frame => {
      const isNodeModule = frame.includes("node_modules");
      if (colorize) {
        const color = isNodeModule ? COLORS.dim + COLORS.gray : COLORS.gray;
        lines.push(`  ${color}${frame}${RESET}`);
      } else {
        lines.push(`  ${frame}`);
      }
    });
    if (frames.length > 8) {
      const more = frames.length - 8;
      lines.push(
        colorize
          ? `  ${COLORS.dim}... ${more} more frames${RESET}`
          : `  ... ${more} more frames`
      );
    }
  }

  return "\n" + lines.join("\n");
}

//* Pretty formatter

export function prettyFormat(
  entry: LogEntry,
  opts: ResolvedLoggerOptions
): string {
  const { colorize, timestampFormat, levelFormat, messageKey } = opts;
  const level = entry.level;
  const theme = LEVEL_COLORS[level] ?? LEVEL_COLORS["info"]!;
  const C = colorize;

  const parts: string[] = [];

  // Timestamp
  if (opts.timestamp) {
    const ts = formatTimestamp(entry._time, timestampFormat);
    parts.push(C ? `${COLORS.gray}${COLORS.gray}${ts}${RESET}` : ts);
  }

  // Level badge
  const levelLabel = formatLevel(level, levelFormat);
  parts.push(
    C ? `${theme.badge} ${levelLabel} ${RESET}` : `[${levelLabel.trim()}]`
  );

  // Logger name
  if (entry._name) {
    parts.push(
      C
        ? `${COLORS.bold}${COLORS.brightCyan}${entry._name}${RESET}`
        : `[${entry._name}]`
    );
  }

  // Message
  const msg = (entry[messageKey] as string) || "";
  const indent = " ".repeat(entry._indent);
  parts.push(C ? `${theme.message}${indent}${msg}${RESET}` : `${indent}${msg}`);

  let line = parts.join(" ");

  // Metadata
  const skip = new Set([
    messageKey,
    "level",
    "levelNum",
    "_indent",
    "_name",
    "_time"
  ]);
  const meta = Object.entries(entry).filter(([k]) => !skip.has(k));

  if (meta.length > 0) {
    const metaParts = meta.map(([k, v]) => {
      if (k === opts.errorKey && v && typeof v === "object") {
        return formatError(v as Record<string, unknown>, C);
      }
      const keyStr = C
        ? `${theme.meta}${k}${RESET}${COLORS.gray}=${RESET}`
        : `${k}=`;
      const valStr = C ? colorizeValue(v) : JSON.stringify(v);
      return `${keyStr}${valStr}`;
    });

    line += C
      ? `\n  ${COLORS.dim}${metaParts.join("  ")}${RESET}`
      : `  { ${metaParts.join(", ")} }`;
  }

  return line;
}

//* JSON formatter

export function jsonFormat(
  entry: LogEntry,
  opts: ResolvedLoggerOptions
): string {
  const { messageKey, levelKey } = opts;
  const skip = new Set([
    messageKey,
    "level",
    "levelNum",
    "_indent",
    "_name",
    "_time"
  ]);

  const out: Record<string, unknown> = {};
  if (opts.timestamp) out["time"] = entry._time?.toISOString();
  out[levelKey] = entry.levelNum;
  out["level"] = entry.level;
  if (entry._name) out["name"] = entry._name;
  out[messageKey] = entry[messageKey];

  for (const [k, v] of Object.entries(entry)) {
    if (!skip.has(k)) out[k] = v;
  }

  return JSON.stringify(out);
}

//* Logfmt formatter

export function logfmtFormat(
  entry: LogEntry,
  opts: ResolvedLoggerOptions
): string {
  const { messageKey } = opts;
  const skip = new Set(["level", "levelNum", "_indent", "_name", "_time"]);
  const pairs: string[] = [];

  if (opts.timestamp) pairs.push(`time=${entry._time?.toISOString()}`);
  pairs.push(`level=${entry.level}`);
  if (entry._name) pairs.push(`logger=${entry._name}`);
  const msg = ((entry[messageKey] as string) || "").replace(/"/g, '\\"');
  pairs.push(`msg="${msg}"`);

  for (const [k, v] of Object.entries(entry)) {
    if (skip.has(k) || k === messageKey) continue;
    const val =
      typeof v === "string" ? `"${v.replace(/"/g, '\\"')}"` : JSON.stringify(v);
    pairs.push(`${k}=${val}`);
  }

  return pairs.join(" ");
}

//* Dispatch

export function applyFormat(
  entry: LogEntry,
  opts: ResolvedLoggerOptions,
  formatOverride?: "pretty" | "json" | "logfmt",
  colorizeOverride?: boolean
): string {
  const effectiveOpts =
    colorizeOverride !== undefined
      ? { ...opts, colorize: colorizeOverride }
      : opts;
  const fmt = formatOverride ?? (opts.prettyPrint ? "pretty" : "json");
  switch (fmt) {
    case "pretty":
      return prettyFormat(entry, effectiveOpts);
    case "json":
      return jsonFormat(entry, effectiveOpts);
    case "logfmt":
      return logfmtFormat(entry, effectiveOpts);
    default:
      return prettyFormat(entry, effectiveOpts);
  }
}
