import { existsSync, mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import pg from "pg";
import "./run.mjs";
export const dir = resolve(".local");
const data = resolve(dir, "postgres");
function binary(name, args, check = true) {
  const proc = spawnSync(
    resolve(
      "node_modules/@embedded-postgres/windows-x64/native/bin/" + name + ".exe",
    ),
    args,
    {
      stdio: args.includes("start") ? "ignore" : "pipe",
      windowsHide: true,
      encoding: "utf8",
      timeout: 35000,
    },
  );
  if (check && proc.status !== 0)
    throw new Error(
      proc.error?.message ||
        proc.stderr ||
        proc.stdout ||
        "PostgreSQL startup failed. Check .local/postgres.log",
    );
  return proc.status;
}
export function stop() {
  if (existsSync(data + "/postmaster.pid"))
    binary("pg_ctl", ["-D", data, "stop", "-m", "fast", "-w"]);
}
export async function database(lite = false) {
  if (!existsSync(".env")) throw new Error("Run pnpm run setup first.");
  process.loadEnvFile(".env");
  const pw = process.env.POSTGRES_PASSWORD;
  if (!pw || !/^[a-f0-9]{64}$/.test(pw))
    throw new Error("POSTGRES_PASSWORD must be 32 bytes in hex.");
  const base =
    "postgresql://pulseops:" +
    pw +
    "@127.0.0.1:" +
    (lite ? "55432" : "55433") +
    "/";
  if (!lite) {
    if (process.platform !== "win32" || process.arch !== "x64")
      throw new Error("Use pnpm dev:lite with Docker Compose on this host.");
    mkdirSync(dir, { recursive: true });
    if (!existsSync(data + "/PG_VERSION")) {
      const pass = resolve(dir, "init-" + process.pid);
      writeFileSync(pass, pw, { mode: 0o600, flag: "wx" });
      try {
        binary("initdb", [
          "-D",
          data,
          "-U",
          "pulseops",
          "--encoding=UTF8",
          "--locale=C",
          "--auth=scram-sha-256",
          "--pwfile=" + pass,
        ]);
      } finally {
        unlinkSync(pass);
      }
    }
    if (binary("pg_ctl", ["-D", data, "status"], false) !== 0)
      binary("pg_ctl", [
        "-D",
        data,
        "-l",
        resolve(dir, "postgres.log"),
        "-o",
        "-h 127.0.0.1 -p 55433 -c shared_buffers=32MB",
        "-w",
        "start",
      ]);
    const client = new pg.Client({
      connectionString: base + "postgres",
      connectionTimeoutMillis: 3000,
    });
    await client.connect();
    try {
      if (
        !(
          await client.query(
            "SELECT 1 FROM pg_database WHERE datname='pulseops_control'",
          )
        ).rowCount
      )
        await client.query("CREATE DATABASE pulseops_control");
    } finally {
      await client.end();
    }
  }
  process.env.DATABASE_URL = base + "pulseops_control";
  process.env.PROFILE = lite ? "lite" : "windows";
  process.env.MAIL_DIR = resolve(dir, "mail");
}
