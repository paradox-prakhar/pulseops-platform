import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { join, delimiter } from "node:path";
if (process.platform === "win32" && process.env.LOCALAPPDATA) {
  const bin = join(
    process.env.LOCALAPPDATA,
    "Programs",
    "DockerDesktop",
    "resources",
    "bin",
  );
  if (existsSync(join(bin, "docker.exe")))
    process.env.PATH = bin + delimiter + process.env.PATH;
}
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
process.env.NEXT_TELEMETRY_DISABLED = "1";
process.env.TURBO_TELEMETRY_DISABLED = "1";
export function run(...args) {
  if (args.some((arg) => !/^[a-zA-Z0-9@:/_-]+$/.test(arg)))
    throw Error("Invalid package script argument");
  const r =
    process.platform === "win32"
      ? spawnSync(["pnpm", ...args].join(" "), {
          stdio: "inherit",
          shell: true,
          windowsHide: true,
        })
      : spawnSync("pnpm", args, { stdio: "inherit" });
  if (r.error || r.status !== 0)
    throw new Error(
      "pnpm " +
        args.join(" ") +
        " failed. " +
        (r.error?.message ?? "Check the output above."),
    );
}
export function app(path, args, cwd) {
  const env = { ...process.env };
  if (cwd === "apps/web") {
    for (const name of [
      "DATABASE_URL",
      "MAIL_DIR",
      "REDIS_PASSWORD",
      "POSTGRES_PASSWORD",
      "RABBITMQ_PASSWORD",
      "SESSION_SECRET",
      "ENCRYPTION_KEY",
      "NOTIFICATION_WEBHOOK",
    ])
      delete env[name];
  }
  return spawn(process.execPath, [path, ...args], {
    cwd,
    env,
    stdio: "inherit",
    windowsHide: true,
  });
}
