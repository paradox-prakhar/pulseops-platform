import pg from "pg";
import { database } from "./postgres.mjs";
import { run } from "./run.mjs";
const verify = process.argv.includes("--check");
await database(false);
const source = new pg.Client({ connectionString: process.env.DATABASE_URL });
await database(true);
if (!verify) run("run", "db:migrate");
const target = new pg.Client({ connectionString: process.env.DATABASE_URL });
const tables = [
  "User",
  "Organization",
  "Membership",
  "Project",
  "Environment",
  "AuditEvent",
];
const skipped = ["Session", "Invitation", "Code"];
const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
try {
  await source.connect();
  await target.connect();
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await target.query("BEGIN");
  await target.query(
    "LOCK TABLE " +
      [...tables, ...skipped].map(quote).join(",") +
      " IN EXCLUSIVE MODE",
  );
  for (const table of [...skipped, ...tables]) {
    const name = quote(table);
    if (
      (!verify || skipped.includes(table)) &&
      (await target.query("SELECT 1 FROM " + name + " LIMIT 1")).rowCount
    )
      throw Error("Target is not empty. No import performed.");
    if (skipped.includes(table)) continue;
    const query = "SELECT * FROM " + name + " ORDER BY 1,2";
    const rows = (await source.query(query)).rows;
    if (!verify)
      for (const row of rows) {
        const fields = Object.keys(row);
        await target.query(
          "INSERT INTO " +
            name +
            " (" +
            fields.map(quote).join(",") +
            ") VALUES (" +
            fields.map((_, i) => "$" + (i + 1)).join(",") +
            ")",
          Object.values(row),
        );
      }
    const copied = (await target.query(query)).rows;
    if (JSON.stringify(rows) !== JSON.stringify(copied))
      throw Error("Data mismatch on " + table);
    console.log(table, rows.length, "verified");
  }
  console.log(
    "Unverified accounts requiring a new link:",
    (await target.query('SELECT 1 FROM "User" WHERE verified=false')).rowCount,
  );
  await target.query("COMMIT");
  await source.query("COMMIT");
  console.log(
    "Verified local transfer. No active sessions or pending links were copied.",
  );
} catch (err) {
  await target.query("ROLLBACK").catch(() => {});
  console.error("Local transfer stopped:", err.code || err.message);
  process.exitCode = 1;
} finally {
  await source.end();
  await target.end();
}
