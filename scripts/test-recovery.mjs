import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { database } from "./postgres.mjs";
import { app } from "./run.mjs";
import assert from "node:assert/strict";
function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 45000,
  }).trim();
}
if (
  process.env.DOCKER_HOST ||
  !/^(npipe:\/\/\/\/\.\/pipe\/(dockerDesktopLinuxEngine|docker_engine)|unix:\/\/\/var\/run\/docker.sock)$/.test(
    docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}"),
  )
)
  throw Error("Requires a local Docker engine");
assert.equal(
  docker("compose", "ps", "--services", "--status", "running", "redis"),
  "redis",
);
await database(true);
process.env.PULSEOPS_TEST_PORT = "4100";
const root = "http://127.0.0.1:4100/health/";
if (await fetch(root + "live").catch(() => null))
  throw Error("Test API port in use");
const api = app("dist/main.js", [], "apps/api");
async function expectStatus(status) {
  for (let n = 0; n < 100; n++) {
    if (api.exitCode !== null) throw Error("Test API stopped");
    const response = await fetch(root + "ready", {
      signal: AbortSignal.timeout(2500),
    }).catch(() => null);
    if (response?.status === status) {
      assert.equal((await fetch(root + "live")).status, 200);
      console.log("Ready", status, "live 200");
      return;
    }
    await delay(300);
  }
  throw Error("Expected readiness " + status);
}
try {
  await expectStatus(200);
  try {
    docker("compose", "stop", "redis");
    await expectStatus(503);
  } finally {
    docker("compose", "up", "-d", "--wait", "redis");
  }
  await expectStatus(200);
} finally {
  api.kill();
}
