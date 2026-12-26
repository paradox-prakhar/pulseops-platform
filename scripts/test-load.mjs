import { guard } from "./local-cluster.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
guard();
execFileSync(
  "docker",
  [
    "run",
    "--rm",
    "-i",
    "--network",
    "kind",
    "grafana/k6:1.0.0@sha256:f21270290d702cbf0a7d6ba5d7ed100b63bcb233b558b885ed787547b3488279",
    "run",
    "--quiet",
    "--no-usage-report",
    "-",
  ],
  {
    input: readFileSync("tests/load/menu.js"),
    stdio: ["pipe", "inherit", "inherit"],
  },
);
