/* eslint-disable @typescript-eslint/no-require-imports */
import fs from "fs";
import {
  LogEntry,
  ResolvedLoggerOptions,
  LogLevelName,
  Transport
} from "./types";
import { LEVELS } from "./types";
import { applyFormat } from "./formatters";

//* Base

export abstract class BaseTransport implements Transport {
  name: string;
  level?: LogLevelName;

  constructor(name: string, level?: LogLevelName) {
    this.name = name;
    this.level = level;
  }

  abstract write(entry: LogEntry, opts: ResolvedLoggerOptions): void;

  protected shouldWrite(entry: LogEntry): boolean {
    if (!this.level) return true;
    return entry.levelNum >= (LEVELS[this.level] ?? 0);
  }

  async flush(): Promise<void> {}
  async close(): Promise<void> {}
}

//* Console

export class ConsoleTransport extends BaseTransport {
  private readonly stderrLevels = new Set(["warn", "error", "fatal"]);

  constructor(opts: { name?: string; level?: LogLevelName } = {}) {
    super(opts.name ?? "console", opts.level);
  }

  write(entry: LogEntry, opts: ResolvedLoggerOptions): void {
    if (!this.shouldWrite(entry)) return;
    const line = applyFormat(entry, opts);
    const stream = this.stderrLevels.has(entry.level)
      ? process.stderr
      : process.stdout;
    stream.write(line + "\n");
  }
}

//* File

export class FileTransport extends BaseTransport {
  private readonly stream: fs.WriteStream;
  private pending = 0;
  private readonly formatOverride: "pretty" | "json" | "logfmt";

  constructor(opts: {
    filename: string;
    flags?: string;
    format?: "pretty" | "json" | "logfmt";
    name?: string;
    level?: LogLevelName;
  }) {
    super(opts.name ?? "file", opts.level);
    this.formatOverride = opts.format ?? "json";
    this.stream = fs.createWriteStream(opts.filename, {
      flags: opts.flags ?? "a",
      encoding: "utf8"
    });
    this.stream.on("error", err => {
      process.stderr.write(`[neonlog] FileTransport error: ${err.message}\n`);
    });
  }

  write(entry: LogEntry, opts: ResolvedLoggerOptions): void {
    if (!this.shouldWrite(entry)) return;
    const line = applyFormat(entry, opts, this.formatOverride, false);
    this.pending++;
    this.stream.write(line + "\n", () => {
      this.pending--;
    });
  }

  async flush(): Promise<void> {
    return new Promise(resolve => {
      if (this.pending === 0) return resolve();
      const interval = setInterval(() => {
        if (this.pending === 0) {
          clearInterval(interval);
          resolve();
        }
      }, 10);
    });
  }

  async close(): Promise<void> {
    return new Promise(resolve => this.stream.end(resolve as () => void));
  }
}

//* Rotating File

export class RotatingFileTransport extends BaseTransport {
  private readonly baseFilename: string;
  private readonly maxSize: number;
  private readonly maxFiles: number;
  private readonly formatOverride: "pretty" | "json" | "logfmt";
  private currentSize = 0;
  private stream!: fs.WriteStream;

  constructor(opts: {
    filename: string;
    maxSize?: number;
    maxFiles?: number;
    format?: "pretty" | "json" | "logfmt";
    name?: string;
    level?: LogLevelName;
  }) {
    super(opts.name ?? "rotating-file", opts.level);
    this.baseFilename = opts.filename;
    this.maxSize = opts.maxSize ?? 10 * 1024 * 1024;
    this.maxFiles = opts.maxFiles ?? 5;
    this.formatOverride = opts.format ?? "json";
    this.openStream();
  }

  private openStream(): void {
    if (this.stream) this.stream.end();
    this.currentSize = fs.existsSync(this.baseFilename)
      ? fs.statSync(this.baseFilename).size
      : 0;
    this.stream = fs.createWriteStream(this.baseFilename, {
      flags: "a",
      encoding: "utf8"
    });
  }

  private rotate(): void {
    this.stream.end();
    for (let i = this.maxFiles - 1; i >= 1; i--) {
      const from = `${this.baseFilename}.${i}`;
      const to = `${this.baseFilename}.${i + 1}`;
      if (fs.existsSync(from)) fs.renameSync(from, to);
    }
    if (fs.existsSync(this.baseFilename)) {
      fs.renameSync(this.baseFilename, `${this.baseFilename}.1`);
    }
    const oldest = `${this.baseFilename}.${this.maxFiles + 1}`;
    if (fs.existsSync(oldest)) fs.unlinkSync(oldest);
    this.openStream();
  }

  write(entry: LogEntry, opts: ResolvedLoggerOptions): void {
    if (!this.shouldWrite(entry)) return;
    const line = applyFormat(entry, opts, this.formatOverride, false) + "\n";
    this.currentSize += Buffer.byteLength(line);
    if (this.currentSize > this.maxSize) this.rotate();
    this.stream.write(line);
  }

  async close(): Promise<void> {
    return new Promise(resolve => this.stream.end(resolve as () => void));
  }
}

//* Stream

export class StreamTransport extends BaseTransport {
  private readonly dest: NodeJS.WritableStream;
  private readonly formatOverride: "pretty" | "json" | "logfmt";
  private readonly colorizeOverride: boolean;

  constructor(opts: {
    stream: NodeJS.WritableStream;
    format?: "pretty" | "json" | "logfmt";
    colorize?: boolean;
    name?: string;
    level?: LogLevelName;
  }) {
    super(opts.name ?? "stream", opts.level);
    this.dest = opts.stream;
    this.formatOverride = opts.format ?? "json";
    this.colorizeOverride = opts.colorize ?? false;
  }

  write(entry: LogEntry, opts: ResolvedLoggerOptions): void {
    if (!this.shouldWrite(entry)) return;
    const line = applyFormat(
      entry,
      opts,
      this.formatOverride,
      this.colorizeOverride
    );
    this.dest.write(line + "\n");
  }
}

//* Memory (useful for tests)

export class MemoryTransport extends BaseTransport {
  logs: LogEntry[] = [];
  private readonly maxEntries: number;

  constructor(
    opts: { maxEntries?: number; name?: string; level?: LogLevelName } = {}
  ) {
    super(opts.name ?? "memory", opts.level);
    this.maxEntries = opts.maxEntries ?? 1000;
  }

  write(entry: LogEntry): void {
    if (!this.shouldWrite(entry)) return;
    this.logs.push({ ...entry });
    if (this.logs.length > this.maxEntries) this.logs.shift();
  }

  clear(): void {
    this.logs = [];
  }

  getLogs(level?: LogLevelName): LogEntry[] {
    return level ? this.logs.filter(l => l.level === level) : this.logs;
  }
}

//* HTTP (batching)

export class HttpTransport extends BaseTransport {
  private readonly url: string;
  private readonly method: string;
  private readonly headers: Record<string, string>;
  private readonly batchSize: number;
  private batch: LogEntry[] = [];
  private readonly timer: NodeJS.Timer;

  constructor(opts: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    batchSize?: number;
    batchIntervalMs?: number;
    name?: string;
    level?: LogLevelName;
  }) {
    super(opts.name ?? "http", opts.level);
    this.url = opts.url;
    this.method = opts.method ?? "POST";
    this.headers = {
      "Content-Type": "application/json",
      ...(opts.headers ?? {})
    };
    this.batchSize = opts.batchSize ?? 10;

    this.timer = setInterval(
      () => this.sendBatch(),
      opts.batchIntervalMs ?? 2000
    );
    (this.timer as NodeJS.Timeout).unref?.();
  }

  write(entry: LogEntry): void {
    if (!this.shouldWrite(entry)) return;
    this.batch.push({ ...entry });
    if (this.batch.length >= this.batchSize) this.sendBatch();
  }

  private sendBatch(): void {
    if (this.batch.length === 0) return;
    const payload = JSON.stringify(this.batch);
    this.batch = [];
    try {
      const parsed = new URL(this.url);
      const lib =
        parsed.protocol === "https:"
          ? (require("https") as typeof import("https"))
          : (require("http") as typeof import("http"));
      const req = lib.request({
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : undefined,
        path: parsed.pathname + parsed.search,
        method: this.method,
        headers: {
          ...this.headers,
          "Content-Length": Buffer.byteLength(payload)
        }
      });
      req.on("error", () => {});
      req.write(payload);
      req.end();
    } catch {
      /* swallow */
    }
  }

  async flush(): Promise<void> {
    this.sendBatch();
  }

  async close(): Promise<void> {
    clearInterval(this.timer as NodeJS.Timeout);
    this.sendBatch();
  }
}

//* Factory

import type {
  ConsoleTransportOptions,
  FileTransportOptions,
  RotatingFileTransportOptions,
  StreamTransportOptions,
  HttpTransportOptions,
  TransportOptions
} from "./types";

export function createTransport(opts: TransportOptions): Transport {
  switch (opts.type) {
    case "console":
      return new ConsoleTransport(opts);
    case "file":
      return new FileTransport(
        opts as FileTransportOptions & { filename: string }
      );
    case "rotating-file":
      return new RotatingFileTransport(
        opts as RotatingFileTransportOptions & { filename: string }
      );
    case "stream":
      return new StreamTransport(
        opts as StreamTransportOptions & { stream: NodeJS.WritableStream }
      );
    case "memory":
      return new MemoryTransport(opts);
    case "http":
      return new HttpTransport(opts as HttpTransportOptions & { url: string });
    default:
      return new ConsoleTransport({} as ConsoleTransportOptions);
  }
}
