/* eslint-disable @typescript-eslint/no-require-imports */
import { Logger } from "./logger";
import { LogLevelName } from "./types";

//* Random ID

export function randomId(length = 16): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++)
    result += chars[Math.floor(Math.random() * chars.length)];
  return result;
}

//* Safe JSON stringify (circular-safe)

export function safeStringify(obj: unknown, indent?: number): string {
  const seen = new WeakSet();
  return JSON.stringify(
    obj,
    (_key, val) => {
      if (typeof val === "object" && val !== null) {
        if (seen.has(val)) return "[Circular]";
        seen.add(val);
      }
      return val as unknown;
    },
    indent
  );
}

//* HTTP Middleware (Express/Connect)

export interface HttpMiddlewareOptions {
  skip?: (req: Req, res: Res) => boolean;
  customSuccessMessage?: (req: Req, res: Res) => string;
  customErrorMessage?: (req: Req, res: Res) => string;
  requestIdHeader?: string;
  generateRequestId?: () => string;
}

//* Minimal types compatible with Express/Node http
interface Req {
  method: string;
  url: string;
  headers: Record<string, string>;
  requestId?: string;
  log?: Logger;
  socket?: { remoteAddress?: string };
}
interface Res {
  statusCode: number;
  setHeader(k: string, v: string): void;
  getHeaders?(): Record<string, unknown>;
  on(ev: string, fn: (...a: unknown[]) => void): void;
  removeListener(ev: string, fn: (...a: unknown[]) => void): void;
}
type NextFn = () => void;

export function httpMiddleware(
  logger: Logger,
  opts: HttpMiddlewareOptions = {}
) {
  const {
    skip = () => false,
    customSuccessMessage = (req: Req, res: Res) =>
      `${req.method} ${req.url} ${res.statusCode}`,
    customErrorMessage = (req: Req, res: Res) =>
      `${req.method} ${req.url} ${res.statusCode}`,
    requestIdHeader = "x-request-id",
    generateRequestId = randomId
  } = opts;

  return function loggerMiddleware(req: Req, res: Res, next: NextFn): void {
    if (
      skip(req, res)
    )
      return next();

    const requestId = req.headers[requestIdHeader] ?? generateRequestId();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    const reqLogger = logger.child({ requestId });
    req.log = reqLogger;

    const startTime = process.hrtime.bigint();
    reqLogger.info(
      { req: { method: req.method, url: req.url, headers: req.headers } },
      `→ ${req.method} ${req.url}`
    );

    const onFinish = (): void => {
      cleanup();
      const ms = Number(process.hrtime.bigint() - startTime) / 1e6;
      const code = res.statusCode;
      const level: LogLevelName =
        code >= 500 ? "error" : code >= 400 ? "warn" : "info";
      const message =
        code >= 400
          ? customErrorMessage(req, res)
          : customSuccessMessage(req, res);
      reqLogger[level](
        { statusCode: code, duration: `${ms.toFixed(2)}ms`, requestId },
        `← ${message}`
      );
    };

    const onError = (err: unknown): void => {
      cleanup();
      reqLogger.error({ err, requestId }, `✖ ${req.method} ${req.url}`);
    };

    const cleanup = (): void => {
      res.removeListener("finish", onFinish);
      res.removeListener("error", onError);
    };

    res.on("finish", onFinish);
    res.on("error", onError);
    next();
  };
}

//* Async context (Node 16+)

type ALS = InstanceType<typeof import("async_hooks").AsyncLocalStorage<Logger>>;

let _storage: ALS | null = null;
try {
  const { AsyncLocalStorage } =
    require("async_hooks") as typeof import("async_hooks");
  _storage = new AsyncLocalStorage<Logger>();
} catch {
  /* Node < 12 */
}

export interface ContextLogger {
  run<T>(context: Record<string, unknown>, fn: () => T): T;
  getLogger(): Logger;
  middleware(req: Req, res: Res, next: NextFn): void;
}

export function createContextLogger(logger: Logger): ContextLogger {
  if (!_storage) {
    process.stderr.write(
      "[neonlog] AsyncLocalStorage unavailable; context will not propagate\n"
    );
    return {
      run: <T>(_ctx: unknown, fn: () => T) => fn(),
      getLogger: () => logger,
      middleware: (_req: unknown, _res: unknown, next: NextFn) => next()
    };
  }

  const storage = _storage;

  return {
    run<T>(context: Record<string, unknown>, fn: () => T): T {
      return storage.run(logger.child(context), fn);
    },
    getLogger(): Logger {
      return storage.getStore() ?? logger;
    },
    middleware(req: Req, _res: Res, next: NextFn): void {
      const requestId = req.headers["x-request-id"] ?? randomId();
      const child = logger.child({ requestId });
      req.log = child;
      storage.run(child, next);
    }
  };
}

//* Log sampling

export function withSampling(
  logger: Logger,
  rates: Partial<Record<LogLevelName, number>>
): Logger {
  return new Proxy(logger, {
    get(target, prop: string) {
      if (prop in rates) {
        const rate = rates[prop as LogLevelName]!;
        return (...args: unknown[]) => {
          if (Math.random() < rate)
            (target as unknown as Record<string, (...a: unknown[]) => void>)[
              prop
            ]?.(...args);
        };
      }
      const val = (target as unknown as Record<string, unknown>)[prop];
      return typeof val === "function"
        ? (val as (...a: unknown[]) => unknown).bind(target)
        : val;
    }
  }) as Logger;
}

//* Rate limiting

export function withRateLimit(
  logger: Logger,
  limits: Partial<Record<LogLevelName, number>>
): Logger {
  const counts: Record<string, number> = {};
  const windows: Record<string, number> = {};

  return new Proxy(logger, {
    get(target, prop: string) {
      if (!(prop in limits)) {
        const val = (target as unknown as Record<string, unknown>)[prop];
        return typeof val === "function"
          ? (val as (...a: unknown[]) => unknown).bind(target)
          : val;
      }
      const limit = limits[prop as LogLevelName]!;
      return (...args: unknown[]) => {
        const now = Math.floor(Date.now() / 1000);
        if (windows[prop] !== now) {
          windows[prop] = now;
          counts[prop] = 0;
        }
        counts[prop] = (counts[prop] ?? 0) + 1;
        if (counts[prop] <= limit) {
          (target as unknown as Record<string, (...a: unknown[]) => void>)[
            prop
          ]?.(...args);
        } else if (counts[prop] === limit + 1) {
          target.warn(
            { level: prop, limit },
            `Rate limit reached for level="${prop}"`
          );
        }
      };
    }
  }) as Logger;
}
