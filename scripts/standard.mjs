import "./run.mjs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
mkdirSync(".local", { recursive: true });
if (!existsSync(".local/worker.env"))
  writeFileSync(
    ".local/worker.env",
    "WORKER_PASSWORD=" + randomBytes(32).toString("hex") + "\n",
    { flag: "wx", mode: 0o600 },
  );
process.loadEnvFile(".local/worker.env");
if (process.argv[2] === "setup") process.exit(0);
import { execFileSync } from "node:child_process";
const run = (...args) =>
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
    { stdio: "inherit", env: { ...process.env, COMPOSE_PARALLEL_LIMIT: "1" } },
  );
const campus = (action) =>
  execFileSync(process.execPath, ["scripts/campus.mjs", action], {
    stdio: "inherit",
  });
if (process.argv[2] === "stop") {
  run("stop", "control-web", "control-api", "worker", "rabbitmq");
  campus("down");
} else {
  campus("container");
  run("up", "--build", "--wait", "-d");
}
