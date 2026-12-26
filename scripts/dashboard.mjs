import { spawn } from "node:child_process";
import { guard, context, config } from "./local-cluster.mjs";
guard();
const child = spawn(
  "kubectl",
  [
    "--context",
    context,
    "--kubeconfig",
    config,
    "-n",
    "monitoring",
    "port-forward",
    "--address",
    "127.0.0.1",
    "deployment/grafana",
    "3310:3000",
  ],
  { stdio: "inherit", windowsHide: true },
);
process.on("SIGINT", () => child.kill());
process.on("SIGTERM", () => child.kill());
child.once("exit", (code) => {
  process.exitCode = code ?? 0;
});
