import {
  LogLevelName,
  LEVELS,
  LEVEL_NAMES,
  LogEntry,
  LogMethod,
  LoggerOptions,
  ResolvedLoggerOptions,
  Transport,
  SerializerMap,
  SerializedError,
  SerializedRequest,
  SerializedResponse
} from "./types";
import { createTransport, ConsoleTransport } from "./transports";

// ─── Default serializers ──────────────────────────────────────────────────────

export const defaultSerializers: SerializerMap = {
  err(err: unknown): SerializedError | unknown {
    if (!(err instanceof Error)) return err;
    return {
      type: err.constructor.name,
      message: err.message,
      stack: err.stack,
      ...("code" in err ? { code: (err as NodeJS.ErrnoException).code } : {})
    };
  },

  req(value: unknown): SerializedRequest {
    const req = (value as Record<string, unknown>) ?? {};
    return {
      method: req["method"] as string,
      url: (req["url"] ?? req["originalUrl"]) as string,
      headers: req["headers"] as Record<string, string | string[] | undefined>,
      remoteAddress: (req["socket"] as Record<string, unknown>)?.[
        "remoteAddress"
      ] as string
    };
  },

  res(value: unknown): SerializedResponse {
    const res = (value as Record<string, unknown>) ?? {};
    return {
      statusCode: res["statusCode"] as number,
      headers:
        typeof res["getHeaders"] === "function"
          ? (res["getHeaders"] as () => Record<string, string | number | string[] | undefined>)()
          : undefined
    };
  }
};

// Hooks 

interface Hooks {
  onWrite: Array<(entry: LogEntry) => void>;
  onError: Array<(err: Error, entry: LogEntry) => void>;
}

// Logger

export class Logger {
  // Level methods — assigned in constructor
  readonly trace!: LogMethod;
  readonly debug!: LogMethod;
  readonly info!: LogMethod;
  readonly warn!: LogMethod;
  readonly error!: LogMethod;
  readonly fatal!: LogMethod;

  protected _options: ResolvedLoggerOptions;
  protected _transports: Transport[];
  protected _children: Logger[];
  protected _bindings: Record<string, unknown>;
  protected _hooks: Hooks;
  protected _indent: number;
  protected _timers: Map<string, bigint>;

  constructor(options: LoggerOptions = {}) {
    this._options = this._resolveOptions(options);
    this._transports = [];
    this._children = [];
    this._bindings = options.bindings ?? {};
    this._indent = 0;
    this._timers = new Map();
    this._hooks = {
      onWrite: options.hooks?.onWrite ?? [],
      onError: options.hooks?.onError ?? []
    };

    // Setup transports
    if (this._options.transport) {
      const configs = Array.isArray(this._options.transport)
        ? this._options.transport
        : [this._options.transport];
      configs.forEach(cfg => this.addTransport(createTransport(cfg)));
    } else {
      this.addTransport(new ConsoleTransport());
    }

    // Bind level methods
    const levels: LogLevelName[] = [
      "trace",
      "debug",
      "info",
      "warn",
      "error",
      "fatal"
    ];
    levels.forEach(level => {
      (this as unknown as Record<string, LogMethod>)[level] = this._log.bind(
        this,
        level
      ) as LogMethod;
    });
  }

  // Options

  private _resolveOptions(opts: LoggerOptions): ResolvedLoggerOptions {
    return {
      level: opts.level ?? (process.env["LOG_LEVEL"] as LogLevelName) ?? "info",
      name: opts.name ?? "",
      colorize: opts.colorize !== false && process.stdout.isTTY !== false,
      prettyPrint: opts.prettyPrint !== false,
      timestamp: opts.timestamp !== false,
      timestampFormat: opts.timestampFormat ?? "short",
      levelFormat: opts.levelFormat ?? "upper",
      serializers: { ...defaultSerializers, ...(opts.serializers ?? {}) },
      redact: opts.redact ?? [],
      depth: opts.depth ?? 4,
      messageKey: opts.messageKey ?? "msg",
      levelKey: opts.levelKey ?? "level",
      errorKey: opts.errorKey ?? "err",
      transport: opts.transport ?? null,
      onError: opts.onError ?? null
    };
  }

  // Transports

  addTransport(transport: Transport): this {
    this._transports.push(transport);
    return this;
  }

  removeTransport(nameOrIndex: string | number): this {
    if (typeof nameOrIndex === "number") {
      this._transports.splice(nameOrIndex, 1);
    } else {
      this._transports = this._transports.filter(t => t.name !== nameOrIndex);
    }
    return this;
  }

  // Child

  child(
    bindings: Record<string, unknown> = {},
    options: Partial<LoggerOptions> = {}
  ): Logger {
    const child = new Logger({
      ...(this._options as LoggerOptions),
      ...options,
      bindings: { ...this._bindings, ...bindings }
    });
    child._transports = this._transports; // share
    child._hooks = this._hooks;
    this._children.push(child);
    return child;
  }

  // withContext

  withContext<T>(
    context: Record<string, unknown>,
    fn: (logger: Logger) => T
  ): T {
    const prev = this._bindings;
    this._bindings = { ...this._bindings, ...context };
    try {
      return fn(this);
    } finally {
      this._bindings = prev;
    }
  }

  // Level management

  setLevel(level: LogLevelName): this {
    if (!(level in LEVELS)) throw new Error(`Unknown level: ${level}`);
    this._options.level = level;
    this._children.forEach(c => c.setLevel(level));
    return this;
  }

  getLevel(): LogLevelName {
    return this._options.level;
  }

  isLevelEnabled(level: LogLevelName): boolean {
    return LEVELS[level] >= LEVELS[this._options.level];
  }

  // Hooks

  onWrite(fn: (entry: LogEntry) => void): this {
    this._hooks.onWrite.push(fn);
    return this;
  }
  onError(fn: (err: Error, entry: LogEntry) => void): this {
    this._hooks.onError.push(fn);
    return this;
  }

  // Timing

  time(label: string): this {
    this._timers.set(label, process.hrtime.bigint());
    return this;
  }

  timeEnd(
    label: string,
    level: LogLevelName = "info",
    meta: Record<string, unknown> = {}
  ): this {
    const start = this._timers.get(label);
    if (!start) {
      this._log("warn", { label }, "timer not found");
      return this;
    }
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    this._timers.delete(label);
    this._log(
      level,
      { ...meta, duration: `${ms.toFixed(3)}ms`, label },
      `⏱  ${label}`
    );
    return this;
  }

  // Table

  table(data: Record<string, unknown>[], columns?: string[]): this {
    if (data.length === 0) return this;
    const cols = columns ?? Object.keys(data[0]!);
    const widths = cols.map(c =>
      Math.max(c.length, ...data.map(r => String(r[c] ?? "").length))
    );
    const sep = "─".repeat(widths.reduce((a, w) => a + w + 3, 1));
    const lines = [sep];
    lines.push(
      "│ " + cols.map((c, i) => c.padEnd(widths[i]!)).join(" │ ") + " │"
    );
    lines.push(sep);
    data.forEach(row => {
      lines.push(
        "│ " +
          cols
            .map((c, i) => String(row[c] ?? "").padEnd(widths[i]!))
            .join(" │ ") +
          " │"
      );
    });
    lines.push(sep);
    this._log("info", {}, "\n" + lines.join("\n"));
    return this;
  }

  // Group

  group(label: string): this {
    this._log("info", {}, `▶ ${label}`);
    this._indent += 2;
    return this;
  }

  groupEnd(): this {
    this._indent = Math.max(0, this._indent - 2);
    return this;
  }

  // Progress

  progress(label: string, value: number, total: number): this {
    const pct = Math.round((value / total) * 100);
    const filled = Math.round(pct / 5);
    const bar = "█".repeat(filled) + "░".repeat(20 - filled);
    this._log("info", { value, total, pct }, `${label} [${bar}] ${pct}%`);
    return this;
  }

  // Flush

  async flush(): Promise<void> {
    await Promise.all(
      this._transports.map(t => t.flush?.() ?? Promise.resolve())
    );
  }

  // Core _log

  protected _log(level: LogLevelName, ...args: unknown[]): void {
    if (!this.isLevelEnabled(level)) return;

    let obj: Record<string, unknown> = {};
    let msg = "";

    if (args.length === 1 && typeof args[0] === "string") {
      msg = args[0];
    } else if (args.length >= 1 && args[0] instanceof Error) {
      obj = { [this._options.errorKey]: args[0] };
      msg = args[0].message;
    } else if (
      args.length >= 1 &&
      typeof args[0] === "object" &&
      args[0] !== null
    ) {
      obj = args[0] as Record<string, unknown>;
      msg = typeof args[1] === "string" ? args[1] : "";
    } else {
      msg = args
        .map(a => (typeof a === "string" ? a : JSON.stringify(a)))
        .join(" ");
    }

    const merged = { ...this._bindings, ...obj };
    const serialized = this._applySerializers(merged);
    this._applyRedact(serialized);

    const entry: LogEntry = {
      level,
      levelNum: LEVELS[level],
      [this._options.messageKey]: msg,
      ...serialized,
      _indent: this._indent,
      _name: this._options.name,
      _time: new Date(),
      msg: ""
    };

    for (const hook of this._hooks.onWrite) {
      try {
        hook(entry);
      } catch {
        /* ignore */
      }
    }

    for (const transport of this._transports) {
      try {
        transport.write(entry, this._options);
      } catch (err) {
        for (const h of this._hooks.onError) h(err as Error, entry);
        this._options.onError?.(err as Error, entry);
      }
    }
  }

  private _applySerializers(
    obj: Record<string, unknown>
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      const serializer = this._options.serializers[key];
      out[key] = serializer ? serializer(val) : val;
    }
    return out;
  }

  private _applyRedact(obj: Record<string, unknown>): void {
    for (const path of this._options.redact) {
      const parts = path.split(".");
      let cur: unknown = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur || typeof cur !== "object") break;
        cur = (cur as Record<string, unknown>)[parts[i]!];
      }
      if (cur && typeof cur === "object") {
        const last = parts[parts.length - 1]!;
        if (last in (cur as object)) {
          (cur as Record<string, unknown>)[last] = "[REDACTED]";
        }
      }
    }
  }
}

export { LEVELS, LEVEL_NAMES };
