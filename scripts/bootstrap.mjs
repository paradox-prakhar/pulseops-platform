import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { run } from "./run.mjs";
if (!existsSync(".env")) {
  const env = readFileSync(".env.example", "utf8").replace(
    /^(POSTGRES_PASSWORD|REDIS_PASSWORD|RABBITMQ_PASSWORD|SESSION_SECRET|ENCRYPTION_KEY)=$/gm,
    (_, key) => key + "=" + randomBytes(32).toString("hex"),
  );
  writeFileSync(".env", env, { mode: 0o600, flag: "wx" });
  console.log("Generated .env for local development.");
}
run("install", "--frozen-lockfile");
run("run", "db:generate");
