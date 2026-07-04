//* ANSI escape helpers

const ESC = "\x1b[";
export const RESET = `${ESC}0m`;

const ansi = (code: number): string => `${ESC}${code}m`;
const rgb = (r: number, g: number, b: number): string =>
  `${ESC}38;2;${r};${g};${b}m`;
const bgRgb = (r: number, g: number, b: number): string =>
  `${ESC}48;2;${r};${g};${b}m`;

//* Color palette

export const COLORS = {
  reset: RESET,

  // Text styles
  bold: ansi(1),
  dim: ansi(2),
  italic: ansi(3),
  underline: ansi(4),
  strikethrough: ansi(9),

  // Foreground
  black: ansi(30),
  red: ansi(31),
  green: ansi(32),
  yellow: ansi(33),
  blue: ansi(34),
  magenta: ansi(35),
  cyan: ansi(36),
  white: ansi(37),
  gray: ansi(90),

  // Bright
  brightRed: ansi(91),
  brightGreen: ansi(92),
  brightYellow: ansi(93),
  brightBlue: ansi(94),
  brightMagenta: ansi(95),
  brightCyan: ansi(96),
  brightWhite: ansi(97),

  // Background
  bgBlack: ansi(40),
  bgRed: ansi(41),
  bgGreen: ansi(42),
  bgYellow: ansi(43),
  bgBlue: ansi(44),
  bgMagenta: ansi(45),
  bgCyan: ansi(46),
  bgWhite: ansi(47),
  bgGray: ansi(100),

  // True-color
  rgb,
  bgRgb,

  compose: (...codes: string[]): string => codes.join("")
} as const;

//* Per-level color themes

export interface LevelTheme {
  badge: string;
  message: string;
  meta: string;
  icon: string;
}

export const LEVEL_COLORS: Record<string, LevelTheme> = {
  trace: {
    badge: COLORS.compose(COLORS.bgGray, COLORS.white, COLORS.bold),
    message: COLORS.compose(COLORS.gray),
    meta: COLORS.compose(COLORS.dim, COLORS.gray),
    icon: COLORS.gray
  },
  debug: {
    badge: COLORS.compose(COLORS.bgBlue, COLORS.white, COLORS.bold),
    message: COLORS.compose(COLORS.brightBlue),
    meta: COLORS.compose(COLORS.dim, COLORS.blue),
    icon: COLORS.blue
  },
  info: {
    badge: COLORS.compose(COLORS.bgGreen, COLORS.black, COLORS.bold),
    message: COLORS.compose(COLORS.brightGreen),
    meta: COLORS.compose(COLORS.dim, COLORS.green),
    icon: COLORS.green
  },
  warn: {
    badge: COLORS.compose(COLORS.bgYellow, COLORS.black, COLORS.bold),
    message: COLORS.compose(COLORS.brightYellow),
    meta: COLORS.compose(COLORS.dim, COLORS.yellow),
    icon: COLORS.yellow
  },
  error: {
    badge: COLORS.compose(COLORS.bgRed, COLORS.white, COLORS.bold),
    message: COLORS.compose(COLORS.brightRed),
    meta: COLORS.compose(COLORS.dim, COLORS.red),
    icon: COLORS.red
  },
  fatal: {
    badge: COLORS.compose(COLORS.bgRgb(128, 0, 128), COLORS.white, COLORS.bold),
    message: COLORS.compose(COLORS.bold, COLORS.magenta),
    meta: COLORS.compose(COLORS.dim, COLORS.magenta),
    icon: COLORS.magenta
  }
};

//* Icons per level

export const ICONS: Record<string, string> = {
  trace: "⬡",
  debug: "⬢",
  info: "●",
  warn: "⚠",
  error: "✖",
  fatal: "☠"
};

//* Syntax-highlight tokens

export const SYNTAX = {
  key: COLORS.brightCyan,
  string: COLORS.brightGreen,
  number: COLORS.brightYellow,
  boolean: COLORS.brightMagenta,
  null: COLORS.gray,
  date: COLORS.brightBlue,
  bracket: COLORS.white
} as const;

//* Colorize a JS value

export function colorizeValue(val: unknown, depth = 0, maxDepth = 4): string {
  if (val === null) return `${SYNTAX.null}null${RESET}`;
  if (val === undefined) return `${SYNTAX.null}undefined${RESET}`;
  if (typeof val === "boolean") return `${SYNTAX.boolean}${val}${RESET}`;
  if (typeof val === "number") return `${SYNTAX.number}${val}${RESET}`;
  if (typeof val === "string") return `${SYNTAX.string}"${val}"${RESET}`;
  if (val instanceof Date) return `${SYNTAX.date}${val.toISOString()}${RESET}`;

  if (Array.isArray(val)) {
    if (depth >= maxDepth) return `${SYNTAX.bracket}[…]${RESET}`;
    const items = val
      .slice(0, 10)
      .map(v => colorizeValue(v, depth + 1, maxDepth));
    return `${SYNTAX.bracket}[${RESET}${items.join(`${COLORS.gray}, ${RESET}`)}${SYNTAX.bracket}]${RESET}`;
  }

  if (typeof val === "object") {
    if (depth >= maxDepth) return `${SYNTAX.bracket}{…}${RESET}`;
    const pairs = Object.entries(val as Record<string, unknown>)
      .slice(0, 15)
      .map(
        ([k, v]) =>
          `${SYNTAX.key}${k}${RESET}${COLORS.gray}:${RESET} ${colorizeValue(v, depth + 1, maxDepth)}`
      );
    return `${SYNTAX.bracket}{${RESET} ${pairs.join(`${COLORS.gray}, ${RESET}`)} ${SYNTAX.bracket}}${RESET}`;
  }

  return String(val);
}

export function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, "");
}
