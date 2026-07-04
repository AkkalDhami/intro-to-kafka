//* Log Levels

export type LogLevelName =
  | "trace"
  | "debug"
  | "info"
  | "warn"
  | "error"
  | "fatal"
  | "silent";

export const LEVELS: Record<LogLevelName, number> = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
  silent: Infinity
};

export const LEVEL_NAMES: Record<number, LogLevelName> = Object.fromEntries(
  Object.entries(LEVELS).map(([k, v]) => [v, k as LogLevelName])
) as Record<number, LogLevelName>;

//* Log Entry (the structured record that travels through the pipeline)

export interface LogEntry {
  level: LogLevelName;
  levelNum: number;
  msg: string;
  _time: Date;
  _name?: string;
  _indent: number;
  [key: string]: unknown;
}

//* Serializers

export type Serializer<T = unknown> = (value: T) => unknown;
export type SerializerMap = Record<string, Serializer>;

//* Transport

export interface Transport {
  name: string;
  level?: LogLevelName;
  write(entry: LogEntry, opts: ResolvedLoggerOptions): void;
  flush?(): Promise<void>;
  close?(): Promise<void>;
}

//* Transport configs

export type FormatType = "pretty" | "json" | "logfmt";
export type LevelFormat = "upper" | "lower" | "short" | "icon";
export type TimestampFormat =
  | "iso"
  | "locale"
  | "time"
  | "unix"
  | "unixms"
  | "short";

interface BaseTransportOptions {
  name?: string;
  level?: LogLevelName;
  format?: FormatType;
}

export interface ConsoleTransportOptions extends BaseTransportOptions {
  type: "console";
  colorize?: boolean;
  prettyPrint?: boolean;
  timestamp?: boolean;
  timestampFormat?: TimestampFormat;
  levelFormat?: LevelFormat;
}

export interface FileTransportOptions extends BaseTransportOptions {
  type: "file";
  filename: string;
  flags?: string;
}

export interface RotatingFileTransportOptions extends BaseTransportOptions {
  type: "rotating-file";
  filename: string;
  maxSize?: number;
  maxFiles?: number;
}

export interface StreamTransportOptions extends BaseTransportOptions {
  type: "stream";
  stream: NodeJS.WritableStream;
  colorize?: boolean;
}

export interface MemoryTransportOptions extends BaseTransportOptions {
  type: "memory";
  maxEntries?: number;
}

export interface HttpTransportOptions extends BaseTransportOptions {
  type: "http";
  url: string;
  method?: string;
  headers?: Record<string, string>;
  batchSize?: number;
  batchIntervalMs?: number;
}

export type TransportOptions =
  | ConsoleTransportOptions
  | FileTransportOptions
  | RotatingFileTransportOptions
  | StreamTransportOptions
  | MemoryTransportOptions
  | HttpTransportOptions;

//* Logger Options

export interface LoggerOptions {
  level?: LogLevelName;
  name?: string;
  colorize?: boolean;
  prettyPrint?: boolean;
  timestamp?: boolean;
  timestampFormat?: TimestampFormat;
  levelFormat?: LevelFormat;
  serializers?: SerializerMap;
  redact?: string[];
  depth?: number;
  messageKey?: string;
  levelKey?: string;
  errorKey?: string;
  transport?: TransportOptions | TransportOptions[];
  bindings?: Record<string, unknown>;
  onError?: (err: Error, entry: LogEntry) => void;
  hooks?: {
    onWrite?: Array<(entry: LogEntry) => void>;
    onError?: Array<(err: Error, entry: LogEntry) => void>;
  };
}

export interface ResolvedLoggerOptions {
  level: LogLevelName;
  name: string;
  colorize: boolean;
  prettyPrint: boolean;
  timestamp: boolean;
  timestampFormat: TimestampFormat;
  levelFormat: LevelFormat;
  serializers: SerializerMap;
  redact: string[];
  depth: number;
  messageKey: string;
  levelKey: string;
  errorKey: string;
  transport: TransportOptions | TransportOptions[] | null;
  onError: ((err: Error, entry: LogEntry) => void) | null;
}

//* Method signatures

export type LogMethod = {
  (msg: string): void;
  (obj: Record<string, unknown>, msg?: string): void;
  (err: Error): void;
};

//* Built-in serialized shapes

export interface SerializedError {
  type: string;
  message: string;
  stack?: string;
  code?: string | number;
}

export interface SerializedRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  remoteAddress?: string;
}

export interface SerializedResponse {
  statusCode?: number;
  headers?: Record<string, string | string[] | number | undefined>;
}
