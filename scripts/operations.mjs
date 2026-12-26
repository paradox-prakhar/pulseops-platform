import { guard, docker, kubectl } from "./local-cluster.mjs";
import { loadImage } from "./cluster-images.mjs";
import { readFileSync } from "node:fs";
guard();
if (process.argv.includes("--build")) {
  docker("build", "-t", "pulseops-operations:local", "services/operations");
  await loadImage("pulseops-operations:local");
}
const id = docker(
  "image",
  "inspect",
  "pulseops-operations:local",
  "--format",
  "{{.Id}}",
);
const source = readFileSync("infra/monitoring/operations.yaml", "utf8").replace(
  "      labels: {app: operations}",
  '      labels: {app: operations}\n      annotations: {pulseops.local/image: "' +
    id +
    '"}',
);
console.log(kubectl(["apply", "-f", "-"], source));
console.log(
  kubectl([
    "rollout",
    "status",
    "-n",
    "monitoring",
    "deployment/operations",
    "--timeout=120s",
  ]),
);
