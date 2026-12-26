import "./run.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
process.loadEnvFile(".local/worker.env");
const compose = (...args) =>
  execFileSync(
    "docker",
    [
      "compose",
      "-f",
      "compose.yaml",
      "-f",
      "compose.standard.yaml",
      "--profile",
      "standard",
      ...args,
    ],
    { encoding: "utf8" },
  );
const services = ["control-api", "control-web", "worker"];
for (const service of services)
  assert.equal(compose("exec", "-T", service, "id", "-u").trim(), "1000");
const base = "http://127.0.0.1:3300";
async function ready() {
  for (let n = 0; n < 90; n++) {
    const result = await fetch(base + "/health/ready", {
      signal: AbortSignal.timeout(2500),
    }).catch(() => null);
    if (result?.ok && (await result.json()).profile === "standard") return;
    await delay(750);
  }
  throw Error("Standard proxy did not reach the control API");
}
await ready();
for (const path of ["/", "/projects", "/docs"])
  assert((await fetch(base + path)).ok);
assert.equal((await fetch(base + "/api/v1/me")).status, 401);
const inspect = () =>
  compose(
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "pulseops",
    "-d",
    "pulseops_control",
    "-Atc",
    `SELECT count(*),has_table_privilege('deploy_worker','"User"','SELECT'),has_table_privilege('deploy_worker','delivery.outbox','SELECT') FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
  ).trim();
const before = inspect();
assert.match(before, /^\d+\|f\|t$/);
compose("restart", ...services);
await ready();
assert.equal(inspect(), before);
assert.equal((await fetch("http://127.0.0.1:3200/health/ready")).status, 200);
console.log(
  "PASS: Standard UI, API proxy, worker grants, UID 1000 and readiness after restart. CampusFlow stayed available.",
);
