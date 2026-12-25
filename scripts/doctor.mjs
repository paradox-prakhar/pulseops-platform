import os from "node:os";
import "./run.mjs";
import { statfsSync } from "node:fs";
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
  const result =
    win && name === "pnpm"
      ? spawnSync("pnpm --version", {
          encoding: "utf8",
          timeout: 7000,
          shell: true,
          windowsHide: true,
        })
      : spawnSync(args.shift(), args, {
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
for (const port of [3000, 4000, 55432, 55433, 56379, 1025, 8025, 5672]) {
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
    : "Recommended: Standard when available.",
  "Use pnpm dev with Docker Compose or pnpm dev:windows for the separate native database.",
);
