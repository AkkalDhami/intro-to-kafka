import assert from "assert";
import {
  createLogger,
  MemoryTransport,
  withSampling,
  withRateLimit,
  Logger
} from "./index";

let passed = 0,
  failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ✗ ${name}: ${(e as Error).message}`);
    failed++;
  }
}

console.log("\n══ NeonLog TypeScript Test Suite ════════════════════\n");

console.log("▶ Logger creation");

test("factory returns Logger instance", () => {
  const log = createLogger();
  assert.ok(log instanceof Logger);
});

test("default level is info", () => {
  assert.strictEqual(createLogger().getLevel(), "info");
});

test("respects custom level", () => {
  assert.strictEqual(createLogger({ level: "debug" }).getLevel(), "debug");
});

test("child inherits parent bindings", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "debug" });
  log.addTransport(mem);
  const child = log.child({ ns: "auth" });
  child.info("hi");
  assert.strictEqual(mem.getLogs()[0]?.["ns"], "auth");
});

test("child merges own bindings", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  const child = log.child({ a: 1 }).child({ b: 2 });
  child.info("hi");
  const entry = mem.getLogs()[0];
  assert.strictEqual(entry?.["a"], 1);
  assert.strictEqual(entry?.["b"], 2);
});

console.log("\n▶ Level filtering");

test("suppresses logs below level", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "warn" });
  log.addTransport(mem);
  log.trace("no");
  log.debug("no");
  log.info("no");
  assert.strictEqual(mem.getLogs().length, 0);
});

test("emits logs at and above level", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "warn" });
  log.addTransport(mem);
  log.warn("yes");
  log.error("yes");
  log.fatal("yes");
  assert.strictEqual(mem.getLogs().length, 3);
});

test("isLevelEnabled returns correct booleans", () => {
  const log = createLogger({ level: "info" });
  assert.strictEqual(log.isLevelEnabled("trace"), false);
  assert.strictEqual(log.isLevelEnabled("debug"), false);
  assert.strictEqual(log.isLevelEnabled("info"), true);
  assert.strictEqual(log.isLevelEnabled("error"), true);
});

test("setLevel changes level dynamically", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "warn" });
  log.addTransport(mem);
  log.debug("no");
  log.setLevel("debug");
  log.debug("yes");
  assert.strictEqual(mem.getLogs().length, 1);
  assert.strictEqual(mem.getLogs()[0]?.msg, "yes");
});

console.log("\n▶ Redaction");

test("redacts top-level fields", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ redact: ["password"] });
  log.addTransport(mem);
  log.info({ password: "secret", user: "alice" }, "login");
  assert.strictEqual(mem.getLogs()[0]?.["password"], "[REDACTED]");
  assert.strictEqual(mem.getLogs()[0]?.["user"], "alice");
});

test("redacts nested fields", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ redact: ["user.token"] });
  log.addTransport(mem);
  log.info({ user: { id: 1, token: "abc" } }, "req");
  const user = mem.getLogs()[0]?.["user"] as Record<string, unknown>;
  assert.strictEqual(user["token"], "[REDACTED]");
  assert.strictEqual(user["id"], 1);
});

console.log("\n▶ Error serializer");

test("serializes Error to structured object", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  log.error({ err: new TypeError("bad input") }, "oops");
  const err = mem.getLogs()[0]?.["err"] as Record<string, unknown>;
  assert.strictEqual(err["type"], "TypeError");
  assert.strictEqual(err["message"], "bad input");
  assert.ok(typeof err["stack"] === "string");
});

test("accepts bare Error as first arg", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  log.error(new RangeError("out of range"));
  const entry = mem.getLogs()[0]!;
  assert.strictEqual(
    (entry["err"] as Record<string, unknown>)["type"],
    "RangeError"
  );
});

console.log("\n▶ Timing");

test("time/timeEnd records duration", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "debug" });
  log.addTransport(mem);
  log.time("op");
  log.timeEnd("op", "debug", { extra: true });
  const entry = mem.getLogs()[0]!;
  assert.ok(typeof entry["duration"] === "string");
  assert.ok((entry["duration"] as string).endsWith("ms"));
  assert.strictEqual(entry["extra"], true);
});

test("timeEnd with unknown label logs a warning", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  log.timeEnd("ghost");
  assert.strictEqual(mem.getLogs()[0]?.level, "warn");
});

console.log("\n▶ withContext");

test("bindings scoped to callback", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  log.withContext({ traceId: "xyz" }, s => s.info("inside"));
  log.info("outside");
  assert.strictEqual(mem.getLogs()[0]?.["traceId"], "xyz");
  assert.strictEqual(mem.getLogs()[1]?.["traceId"], undefined);
});

console.log("\n▶ Hooks");

test("onWrite hook is called for each log", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  const calls: string[] = [];
  log.onWrite(entry => calls.push(entry.level));
  log.info("a");
  log.warn("b");
  log.error("c");
  assert.deepStrictEqual(calls, ["info", "warn", "error"]);
});

console.log("\n▶ MemoryTransport");

test("caps at maxEntries", () => {
  const mem = new MemoryTransport({ maxEntries: 3 });
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  for (let i = 0; i < 10; i++) log.info(`msg ${i}`);
  assert.strictEqual(mem.getLogs().length, 3);
});

test("clear() empties the buffer", () => {
  const mem = new MemoryTransport();
  const log = createLogger();
  log.addTransport(mem);
  log.info("a");
  log.info("b");
  mem.clear();
  assert.strictEqual(mem.getLogs().length, 0);
});

test("getLogs filters by level", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  log.info("a");
  log.warn("b");
  log.info("c");
  assert.strictEqual(mem.getLogs("info").length, 2);
  assert.strictEqual(mem.getLogs("warn").length, 1);
});

console.log("\n▶ withSampling");

test("0% rate never emits", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  const s = withSampling(log, { debug: 0 });
  for (let i = 0; i < 100; i++) s.debug("nope");
  assert.strictEqual(mem.getLogs().length, 0);
});

test("100% rate always emits", () => {
  const mem = new MemoryTransport();
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  const s = withSampling(log, { debug: 1 });
  for (let i = 0; i < 10; i++) s.debug("yes");
  assert.strictEqual(mem.getLogs().length, 10);
});

console.log("\n▶ withRateLimit");

test("caps log count per level per second", () => {
  const mem = new MemoryTransport({ maxEntries: 200 });
  const log = createLogger({ level: "trace" });
  log.addTransport(mem);
  const rl = withRateLimit(log, { info: 3 });
  for (let i = 0; i < 10; i++) rl.info("hi");
  assert.strictEqual(
    mem.getLogs("info").filter(e => e["msg"] === "hi").length,
    3
  );
});

console.log("\n▶ Custom serializers");

test("custom serializer transforms field", () => {
  const mem = new MemoryTransport();
  const log = createLogger({
    serializers: { user: u => ({ id: (u as Record<string, unknown>)["id"] }) }
  });
  log.addTransport(mem);
  log.info({ user: { id: 7, secret: "sssh" } }, "ok");
  const user = mem.getLogs()[0]?.["user"] as Record<string, unknown>;
  assert.strictEqual(user["id"], 7);
  assert.strictEqual(user["secret"], undefined);
});

console.log(`\n══ Results: ${passed} passed, ${failed} failed ══\n`);
if (failed > 0) process.exit(1);
