// ─── 1. Basic Logger ──────────────────────────────────────────────────────────

import createLogger, {
  MemoryTransport,
  withRateLimit,
  withSampling
} from "./logger";

const log = createLogger({
  name: "myapp",
  level: "trace",
  prettyPrint: true,
  colorize: true,
  timestamp: true,
  timestampFormat: "iso", // 'iso' | 'short' | 'time' | 'unix' | 'locale'
  levelFormat: "icon", // 'upper' | 'lower' | 'short' | 'icon'
  redact: ["password", "user.token"]
});

console.log("\n━━━ 1. All Log Levels ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

log.trace("Entering function with args");
log.debug({ userId: 42, action: "fetch" }, "Fetching user record");
log.info("Server started on port 3000");
log.warn({ threshold: 90, current: 95 }, "Memory usage exceeding threshold");
log.error({ err: new Error("ECONNREFUSED") }, "Database connection failed");
log.fatal({ exitCode: 1 }, "Unrecoverable error — shutting down");

// ─── 2. Type-safe metadata ────────────────────────────────────────────────────

console.log("\n━━━ 2. Typed Metadata & Redaction ━━━━━━━━━━━━━━━━━━━\n");

interface UserContext {
  id: number;
  name: string;
  token: string;
}

const user: UserContext = { id: 1, name: "Alice", token: "secret-abc" };

log.info(
  { user, password: "hunter2", tags: ["api", "v2"], duration: "142ms" },
  "Request completed — token & password are redacted"
);

// ─── 3. Child Loggers ─────────────────────────────────────────────────────────

console.log("\n━━━ 3. Child Loggers ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

const dbLog = log.child({ component: "database", pool: "primary" });
const apiLog = log.child({ component: "api", version: "v2" });

dbLog.info("Connected to PostgreSQL");
dbLog.debug(
  { query: "SELECT * FROM users WHERE id=$1", params: [42] },
  "Executing query"
);
apiLog.info({ endpoint: "/users", method: "GET" }, "Incoming request");
apiLog.warn("Rate limit approaching");

// ─── 4. Error Logging ─────────────────────────────────────────────────────────

console.log("\n━━━ 4. Error Logging with Stack Trace ━━━━━━━━━━━━━━━\n");

try {
  JSON.parse("{ invalid json }");
} catch (err) {
  log.error({ err }, "Failed to parse configuration file");
}

const dbErr = Object.assign(new Error("Timeout"), {
  code: "ETIMEOUT",
  query: "SELECT 1"
});
log.error({ err: dbErr }, "Query timeout");

// ─── 5. Performance Timing ────────────────────────────────────────────────────

console.log("\n━━━ 5. Performance Timing ━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

log.time("db:query");
for (let i = 0; i < 1e6; i++) {
  /* simulate work */
}
log.timeEnd("db:query", "info", { query: "SELECT users" });

log.time("render");
for (let i = 0; i < 5e5; i++) {
  /* simulate work */
}
log.timeEnd("render", "debug");

// ─── 6. Table Output ─────────────────────────────────────────────────────────

console.log("\n━━━ 6. Table Output ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

interface ServiceStatus {
  service: string;
  status: string;
  latency: string;
  uptime: string;
}
const services: ServiceStatus[] = [
  {
    service: "auth-api",
    status: "healthy",
    latency: "12ms",
    uptime: "99.98%"
  },
  {
    service: "user-api",
    status: "healthy",
    latency: "8ms",
    uptime: "99.99%"
  },
  {
    service: "billing-api",
    status: "degraded",
    latency: "450ms",
    uptime: "97.50%"
  },
  { service: "email-svc", status: "down", latency: "N/A", uptime: "0%" }
];

log.table(services as unknown as Record<string, unknown>[]);

// ─── 7. Groups ────────────────────────────────────────────────────────────────

console.log("\n━━━ 7. Indented Groups ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

log.group("Startup sequence");
log.info("Loading configuration");
log.info("Connecting to database");
log.group("Migrations");
log.info("Running 001_create_users.sql");
log.info("Running 002_add_indexes.sql");
log.groupEnd();
log.info("Starting HTTP server");
log.groupEnd();

// ─── 8. Progress Bars ─────────────────────────────────────────────────────────

console.log("\n━━━ 8. Progress Bars ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

([0, 25, 60, 100] as const).forEach(v =>
  log.progress("Seeding database", v, 100)
);

// ─── 9. Dynamic Level Management ─────────────────────────────────────────────

console.log("\n━━━ 9. Dynamic Level Management ━━━━━━━━━━━━━━━━━━━━\n");

const dynLog = createLogger({ level: "warn" });
dynLog.debug("This will NOT appear (below warn)");
dynLog.warn("This WILL appear");
dynLog.setLevel("debug");
dynLog.debug("Now debug is visible!");
console.log(`  isLevelEnabled('trace') → ${dynLog.isLevelEnabled("trace")}`);
console.log(`  isLevelEnabled('debug') → ${dynLog.isLevelEnabled("debug")}`);

// ─── 10. JSON format ──────────────────────────────────────────────────────────

console.log("\n━━━ 10. JSON Format (for log aggregators) ━━━━━━━━━━\n");

const jsonLog = createLogger({
  name: "json-mode",
  prettyPrint: false,
  colorize: false
});
jsonLog.info({ userId: 99, action: "login" }, "User authenticated");
jsonLog.warn({ code: "RATE_LIMIT", remaining: 0 }, "Rate limit exceeded");

// ─── 11. Multiple Transports ─────────────────────────────────────────────────

console.log("\n━━━ 11. Multiple Transports ━━━━━━━━━━━━━━━━━━━━━━━━\n");

const mem = new MemoryTransport({ maxEntries: 100 });
const multi = createLogger({ name: "multi", level: "debug" });
multi.addTransport(mem);

multi.info("Stored in both console AND memory");
multi.error({ code: 404 }, "Not found");

console.log(`  Memory captured ${mem.getLogs().length} entries`);
console.log(`  Error entries:  ${mem.getLogs("error").length}`);
mem.clear();

// ─── 12. withContext ─────────────────────────────────────────────────────────

console.log("\n━━━ 12. Scoped Bindings ━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

log.withContext({ traceId: "abc-123", tenant: "acme" }, scoped => {
  scoped.info("Processing tenant request");
  scoped.debug({ records: 42 }, "Records loaded");
});
log.info("Context has been restored");

// ─── 13. Hooks ────────────────────────────────────────────────────────────────

console.log("\n━━━ 13. Lifecycle Hooks ━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

const hookedLog = createLogger({ name: "hooked" });
hookedLog.onWrite(entry => {
  if (entry.level === "error") {
    process.stderr.write(`[hook] ERROR detected: ${entry["msg"]}\n`);
  }
});
hookedLog.error("Something went wrong (hook will fire)");

// ─── 14. Sampling & Rate Limiting ────────────────────────────────────────────

console.log("\n━━━ 14. Sampling & Rate Limiting ━━━━━━━━━━━━━━━━━━━\n");

const sampledLog = withSampling(log, { debug: 0.5 });
for (let i = 0; i < 4; i++)
  sampledLog.debug(`Debug sample ${i + 1} (50% chance)`);

const rateLimitedLog = withRateLimit(log, { info: 3 });
for (let i = 0; i < 5; i++) rateLimitedLog.info(`Rate-limited info ${i + 1}`);

// ─── 15. Custom serializer ───────────────────────────────────────────────────

console.log("\n━━━ 15. Custom Serializers ━━━━━━━━━━━━━━━━━━━━━━━━━\n");

interface DatabaseRecord {
  id: number;
  createdAt: Date;
  sensitiveField: string;
}

const customLog = createLogger({
  name: "custom-serializer",
  serializers: {
    record(val: unknown) {
      const r = val as DatabaseRecord;
      return { id: r.id, createdAt: r.createdAt.toISOString() }; // strip sensitiveField
    }
  }
});

customLog.info(
  { record: { id: 42, createdAt: new Date(), sensitiveField: "hidden" } },
  "Record loaded"
);

console.log("\n━━━ Done! ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
