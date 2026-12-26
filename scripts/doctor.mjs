import os from "node:os";
import "./run.mjs";
import { statfsSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { spawnSync } from "node:child_process";
const win = process.platform === "win32";
const gb = (n) => (n / 2 ** 30).toFixed(1);
const fs = statfsSync(".");
console.log(
  os.version(),
  os.arch(),
  os.cpus()[0]?.model,
  os.availableParallelism(),
  "threads",
);
console.log(
  "RAM",
  gb(os.freemem()),
  "of",
  gb(os.totalmem()),
  "GiB available. Disk free",
  gb(fs.bavail * fs.bsize),
  "GiB",
);
for (const name of [
  "git",
  "node",
  "pnpm",
  "python",
  "uv",
  "docker",
  "docker compose",
  "kubectl",
  "kind",
  "helm",
]) {
  const args = (
    name +
    " " +
    (name === "kubectl"
      ? "version --client"
      : name === "docker compose"
        ? "version"
        : name === "helm"
          ? "version --short"
          : "--version")
  ).split(" ");
  const executable = args.shift();
  const localBinary =
    win &&
    ["kind", "helm"].includes(name) &&
    existsSync(".local/" + name + ".exe");
  const result =
    win && name === "pnpm"
      ? spawnSync("pnpm --version", {
          encoding: "utf8",
          timeout: 7000,
          shell: true,
          windowsHide: true,
        })
      : spawnSync(localBinary ? ".local/" + name + ".exe" : executable, args, {
          encoding: "utf8",
          timeout: 7000,
          windowsHide: true,
        });
  console.log(
    name,
    result.status === 0
      ? result.stdout.trim().split("\n")[0]
      : "missing or unavailable",
  );
}
for (const port of [
  3000, 4000, 3200, 3300, 4300, 55432, 55433, 55434, 56379, 1025, 8025, 1026,
  8026, 55672, 3210, 8036, 3310,
]) {
  await new Promise((resolve) => {
    const s = createServer();
    s.once("error", (e) => {
      console.log(port, e.code);
      resolve();
    });
    s.listen(port, "127.0.0.1", () => {
      console.log(port, "free");
      s.close(resolve);
    });
  });
}
console.log(
  os.freemem() < 8 * 2 ** 30
    ? "Recommended: Lite."
    : "Standard is available with pnpm standard:up.",
  "Use pnpm dev with Docker Compose or pnpm dev:windows for the separate native database.",
);
