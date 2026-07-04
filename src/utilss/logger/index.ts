import { Logger, defaultSerializers, LEVELS, LEVEL_NAMES } from "./logger";
import {
  LoggerOptions,
  LogLevelName,
  Transport,
  TransportOptions
} from "./types";
import {
  BaseTransport,
  ConsoleTransport,
  FileTransport,
  RotatingFileTransport,
  StreamTransport,
  MemoryTransport,
  HttpTransport,
  createTransport
} from "./transports";
import {
  httpMiddleware,
  createContextLogger,
  withSampling,
  withRateLimit,
  safeStringify,
  randomId,
  HttpMiddlewareOptions,
  ContextLogger
} from "./utils";
import {
  COLORS,
  LEVEL_COLORS,
  ICONS,
  colorizeValue,
  stripAnsi,
  RESET
} from "./colors";
import {
  prettyFormat,
  jsonFormat,
  logfmtFormat,
  formatTimestamp,
  formatLevel
} from "./formatters";

//* Factory

export function createLogger(options: LoggerOptions = {}): Logger {
  return new Logger(options);
}

//* Named exports

export {
  //* Core
  Logger,
  LEVELS,
  LEVEL_NAMES,
  defaultSerializers,

  //* Transports
  BaseTransport,
  ConsoleTransport,
  FileTransport,
  RotatingFileTransport,
  StreamTransport,
  MemoryTransport,
  HttpTransport,
  createTransport,

  //* Middleware & utilities
  httpMiddleware,
  createContextLogger,
  withSampling,
  withRateLimit,
  safeStringify,
  randomId,

  //* Colors & formatting (for plugins/extensions)
  COLORS,
  LEVEL_COLORS,
  ICONS,
  colorizeValue,
  stripAnsi,
  RESET,
  prettyFormat,
  jsonFormat,
  logfmtFormat,
  formatTimestamp,
  formatLevel
};

//* Type re-exports

export type {
  LogLevelName,
  LoggerOptions,
  Transport,
  TransportOptions,
  HttpMiddlewareOptions,
  ContextLogger
};

export type {
  LogEntry,
  ResolvedLoggerOptions,
  SerializerMap,
  Serializer,
  SerializedError,
  SerializedRequest,
  SerializedResponse,
  FormatType,
  LevelFormat,
  TimestampFormat
} from "./types";

//* Default export
export default createLogger;
