import { config, context, ns, guard, docker } from "./local-cluster.mjs";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
guard();
// Keep the archive in memory. Only the new, network-less fixture receives writes.
const read = (command, args, input) => {
  const r = spawnSync(command, args, {
    input,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 90000,
  });
  if (r.status !== 0)
    throw Error(
      "Snapshot or restore command failed: " +
        command +
        " " +
        args[0] +
        ". Check the database, available memory and archive size.",
    );
  return r.stdout;
};
const sources = [
  [
    "control",
    "pulseops",
    "pulseops_control",
    ["User", "Organization", "Project"],
    ["docker", "exec", "pulseops-postgres-1"],
  ],
  [
    "compose",
    "campus_admin",
    "campusflow",
    ["Account", "Order", "MenuItem"],
    ["docker", "exec", "campusflow-campus-db-1"],
  ],
  [
    "kind",
    "campus_admin",
    "campusflow",
    ["Account", "Order", "MenuItem"],
    [
      "kubectl",
      "--kubeconfig",
      config,
      "--context",
      context,
      "-n",
      ns,
      "exec",
      "campus-db-0",
      "--",
    ],
  ],
];
const started = performance.now();
const fixture = docker(
  "run",
  "-d",
  "--rm",
  "--network",
  "none",
  "--memory=320m",
  "--tmpfs",
  "/var/lib/postgresql:rw,size=200m",
  "-e",
  "POSTGRES_HOST_AUTH_METHOD=trust",
  "postgres:18.7-alpine",
  "-c",
  "listen_addresses=",
);
assert.match(fixture, /^[a-f0-9]{64}$/);
const exec = ["exec", "-i", fixture];
try {
  for (let i = 0; ; i++) {
    try {
      docker("exec", fixture, "pg_isready", "-U", "postgres", "-d", "postgres");
      break;
    } catch {
      if (i === 50) throw Error("Restore target did not start");
      await delay(500);
    }
  }
  for (const [label, user, db, tables, [command, ...prefix]] of sources) {
    const start = performance.now();
    const sql =
      "SELECT " +
      tables.map((t) => '(SELECT count(*) FROM public."' + t + '")').join(",");
    const settings = ["-U", user, "-d", db];
    const counts = () =>
      read(command, [...prefix, "psql", ...settings, "-XAtc", sql])
        .toString()
        .trim();
    const before = counts();
    const archive = read(command, [
      ...prefix,
      "pg_dump",
      ...settings,
      "--no-owner",
      "--no-privileges",
      "-Fc",
    ]);
    assert.equal(archive.subarray(0, 5).toString(), "PGDMP");
    const name = "restore_" + label;
    read("docker", [...exec, "createdb", "-U", "postgres", name]);
    read(
      "docker",
      [
        ...exec,
        "pg_restore",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "-U",
        "postgres",
        "-d",
        name,
      ],
      archive,
    );
    archive.fill(0);
    const restored = read("docker", [
      ...exec,
      "psql",
      "-U",
      "postgres",
      "-d",
      name,
      "-XAtc",
      sql,
    ])
      .toString()
      .trim();
    assert.equal(
      before,
      counts(),
      "Source changed during the drill. Retry when idle.",
    );
    assert.equal(before, restored, "Restored row counts differ");
    console.log(
      label,
      tables.join("/"),
      "counts match",
      Math.round(performance.now() - start),
      "ms",
    );
  }
} finally {
  docker("stop", "--time", "5", fixture);
}
console.log(
  "Snapshot, restore, verification and cleanup",
  Math.round(performance.now() - started),
  "ms",
);
