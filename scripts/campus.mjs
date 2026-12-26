import { run } from "./run.mjs";
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { adminURL, migrate } from "./campus-db.mjs";
import pg from "pg";
const [, , action] = process.argv;
const hex = (n = 32) => randomBytes(n).toString("hex");
const file = ".local/campus.env";
mkdirSync(".local", { recursive: true });
if (!existsSync(file)) {
  const vars = {
    CAMPUS_ADMIN_PASSWORD: hex(),
    CAMPUS_DB_PASSWORD: hex(),
    COMMONS_PASSWORD: hex(10),
    LIBRARY_PASSWORD: hex(10),
  };
  writeFileSync(
    file,
    Object.entries(vars)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { mode: 0o600, flag: "wx" },
  );
}
process.loadEnvFile(file);
writeFileSync(
  ".local/campus-staff.txt",
  ["commons", "library"]
    .map(
      (name) =>
        name +
        "@campus.test    " +
        process.env[name.toUpperCase() + "_PASSWORD"],
    )
    .join("\n") + "\n",
  { mode: 0o600 },
);
const compose = (...args) =>
  execFileSync(
    "docker",
    ["compose", "--env-file", file, "-f", "compose.campus.yaml", ...args],
    { stdio: "inherit" },
  );
if (action === "setup") process.exit(0);
if (action === "down") {
  compose("--profile", "standard", "down");
  process.exit(0);
}
if (action === "container") {
  compose("--profile", "standard", "up", "-d", "--build", "--wait");
  process.exit(0);
}
compose("up", "-d", "--wait", "campus-db", "campus-mail");
const testing = action === "test";
const name = testing ? "test_" + hex(8) : "campusflow";
const port = testing ? 3201 : 3200;
if (action === "dev") run("run", "campus:build");
let admin, child, replica;
try {
  if (testing) {
    admin = new pg.Client({ connectionString: adminURL("postgres") });
    await admin.connect();
    await admin.query("CREATE DATABASE " + name);
  }
  await migrate(name);
  if (action === "up") console.log("CampusFlow data services are ready.");
  else {
    const env = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      HOME: process.env.HOME,
      TEMP: process.env.TEMP,
      CAMPUS_DB_PASSWORD: process.env.CAMPUS_DB_PASSWORD,
      CAMPUS_DB_NAME: name,
      CAMPUS_PORT: String(port),
      CAMPUS_PUBLIC: resolve("apps/campusflow/out"),
    };
    if (
      !process.argv.includes("--api-only") &&
      !existsSync(env.CAMPUS_PUBLIC + "/index.html")
    )
      throw Error("Run pnpm campus:build before testing");
    if (
      await fetch("http://127.0.0.1:" + port + "/health/ready").catch(
        () => null,
      )
    )
      throw Error("Campus port already in use");
    child = spawn(process.execPath, ["services/campus-api/dist/main.js"], {
      env,
      stdio: "inherit",
      windowsHide: true,
    });
    if (testing) {
      replica = spawn(process.execPath, ["services/campus-api/dist/main.js"], {
        env: { ...env, CAMPUS_PORT: "3202" },
        stdio: "inherit",
        windowsHide: true,
      });
      for (let n = 0; ; n++) {
        if (child.exitCode !== null || replica.exitCode !== null || n === 150)
          throw Error("CampusFlow failed to start");
        if (
          (await fetch("http://127.0.0.1:3201/health/ready").catch(() => null))
            ?.ok &&
          (await fetch("http://127.0.0.1:3202/health/ready").catch(() => null))
            ?.ok
        )
          break;
        await delay(250);
      }
      const { checkCampus } = await import("../tests/campus/check.mjs");
      await checkCampus();
      if (!process.argv.includes("--api-only"))
        await (await import("../tests/campus/browser.mjs")).checkBrowser();
    } else {
      process.on("SIGINT", () => child.kill());
      process.on("SIGTERM", () => child.kill());
      process.exitCode = (await new Promise((r) => child.once("exit", r))) ?? 0;
    }
  }
} finally {
  for (const server of [replica, child]) {
    if (server && server.exitCode === null && server.signalCode === null) {
      server.kill();
      await new Promise((r) => server.once("exit", r));
    }
  }
  if (admin) {
    try {
      await admin.query("DROP DATABASE " + name);
    } finally {
      await admin.end();
    }
  }
}
