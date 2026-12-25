import { database, stop } from "./postgres.mjs";
import { run, app } from "./run.mjs";
const lite = process.argv.includes("lite") || process.platform !== "win32";
if (lite) run("run", "infra:up");
await database(lite);
run("run", "db:migrate");
run("--filter", "@pulseops/api", "build");
const children = [
  app("dist/main.js", [], "apps/api"),
  app(
    "node_modules/next/dist/bin/next",
    ["dev", "--webpack", "-H", "127.0.0.1"],
    "apps/web",
  ),
];
let closing = false;
function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill();
  if (!lite) stop();
  process.exitCode = code;
}
process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());
children.forEach((child) => child.on("exit", (code) => shutdown(code ?? 1)));
