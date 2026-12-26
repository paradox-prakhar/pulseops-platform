import pg from "pg";
import { execFileSync } from "node:child_process";
const password = process.env.WORKER_PASSWORD;
if (!/^[a-f0-9]{64}$/.test(password || ""))
  throw Error("Worker setup required");
execFileSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  { stdio: "inherit" },
);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  if (
    !(
      await client.query("SELECT 1 FROM pg_roles WHERE rolname='deploy_worker'")
    ).rowCount
  )
    await client.query(
      "CREATE ROLE deploy_worker LOGIN PASSWORD '" + password + "'",
    );
  await client.query("GRANT USAGE ON SCHEMA delivery TO deploy_worker");
  await client.query(
    "GRANT SELECT,UPDATE(state,attempt) ON delivery.job TO deploy_worker",
  );
  await client.query(
    "GRANT SELECT,INSERT,UPDATE(published,processed) ON delivery.outbox TO deploy_worker",
  );
  await client.query("GRANT INSERT ON delivery.history TO deploy_worker");
} finally {
  await client.end();
}
