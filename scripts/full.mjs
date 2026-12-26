import { run } from "./run.mjs";
import {
  guard,
  localEngine,
  kubectl,
  json,
  node,
  docker,
  config,
  ns,
} from "./local-cluster.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { serve } from "./forward.mjs";
import { checkPolicy } from "./check-policy.mjs";

const call = (file, ...args) =>
  execFileSync(file, args, { stdio: "inherit", windowsHide: true });
const script = (file, ...args) =>
  call(process.execPath, "scripts/" + file + ".mjs", ...args);
async function waitFor(label, test) {
  for (let i = 0; i < 45; i++) {
    try {
      if (await test()) return;
    } catch {
      /* A starting dependency may not accept requests yet. */
    }
    if (i === 0) console.log("Waiting for " + label);
    await delay(2500);
  }
  throw Error(
    label +
      " did not become ready. Check Docker Desktop and docs/KUBERNETES.md.",
  );
}
async function responds(port, path, marker) {
  try {
    const r = await fetch("http://127.0.0.1:" + port + path, {
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    return r.ok && (await r.text()).includes(marker);
  } catch {
    return false;
  }
}
const managed = (kind, name, namespace) =>
  kubectl([
    "get",
    kind,
    name,
    "-n",
    namespace,
    "--ignore-not-found",
    "-o",
    "name",
  ]);
console.log("Checking local Docker engine");
try {
  localEngine();
} catch (err) {
  if (
    process.platform !== "win32" ||
    process.env.DOCKER_HOST ||
    ![
      "npipe:////./pipe/docker_engine",
      "npipe:////./pipe/dockerDesktopLinuxEngine",
    ].includes(
      docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}"),
    )
  )
    throw err;
  call("docker", "desktop", "start");
  await waitFor("Docker", () => {
    localEngine();
    return true;
  });
}
const identity = ".local/pulseops-local.json";
const known = existsSync(identity);
if (known) {
  const id = docker("inspect", "--format", "{{.Id}}", node);
  const hash = createHash("sha256").update(readFileSync(config)).digest("hex");
  if (JSON.stringify({ id, hash }) !== readFileSync(identity, "utf8"))
    throw Error("Unknown cluster. Restore the paired workspace first.");
  if (docker("inspect", "--format", "{{.State.Running}}", id) !== "true")
    docker("start", id);
  await waitFor("the saved cluster", () => {
    guard();
    return true;
  });
} else if (
  existsSync(config) ||
  docker("ps", "-a", "--filter", "name=^/" + node + "$", "--format", "{{.ID}}")
)
  throw Error("Use the original installation folder for this cluster.");
if (
  !existsSync(".env") ||
  (!existsSync("node_modules/.bin/prisma.cmd") && process.platform === "win32")
)
  run("run", "setup");
const healthy = docker(
  "ps",
  "--filter",
  "health=healthy",
  "--format",
  "{{.Names}}",
).split(/\s+/);
if (
  ![
    "pulseops-control-api-1",
    "pulseops-control-web-1",
    "pulseops-worker-1",
    "campusflow-campus-1",
    "pulseops-rabbitmq-1",
    "pulseops-postgres-1",
    "pulseops-redis-1",
    "pulseops-mailpit-1",
    "campusflow-campus-db-1",
    "campusflow-campus-mail-1",
  ].every((n) => healthy.includes(n))
)
  run("run", "standard:up");
if (process.platform === "win32")
  call("powershell.exe", "-NoProfile", "-File", "scripts/prepare-kind.ps1");
if (
  !known ||
  !managed("deployment", "campusflow", ns) ||
  !managed("deployment", "pulseops-agent", "pulseops-system")
)
  script("cluster-up");
guard();
const network = ["-n", "kube-system", "ds/kindnet"];
const limits = json("get", ...network).spec.template.spec.containers[0]
  .resources.limits;
if (limits.cpu === "100m")
  kubectl(["set", "resources", ...network, "--limits=cpu=500m,memory=128Mi"]);
kubectl(["rollout", "status", ...network, "--timeout=120s"]);
const controllerLog = kubectl(["logs", ...network, "--tail=500"]);
const stopped = controllerLog.lastIndexOf(
  '"Shutting down controller" name="kube-network-policies"',
);
if (
  stopped >= 0 &&
  stopped >
    controllerLog.lastIndexOf(
      '"Caches are synced" controller="kube-network-policies"',
    )
) {
  console.log("Restarting the stopped local Kind policy controller");
  kubectl(["rollout", "restart", ...network]);
  kubectl(["rollout", "status", ...network, "--timeout=120s"]);
}
await waitFor("CampusFlow", () => responds(3210, "/health/ready", ""));
await checkPolicy();
if (!managed("statefulset", "argocd-application-controller", "argocd"))
  script("argo-core");
if (!managed("applications.argoproj.io", "campusflow", "argocd"))
  console.log(
    "Helm bootstrap active. See docs/KUBERNETES.md to review and approve the first GitOps revision.",
  );
const monitoring = json("get", "deployments", "-n", "monitoring").items.map(
  (d) => d.metadata.name,
);
if (
  !["loki", "tempo", "alloy", "alertmanager"].every((n) =>
    monitoring.includes(n),
  )
)
  script("signals");
if (!["prometheus", "grafana"].every((n) => monitoring.includes(n)))
  script("monitoring");
if (!monitoring.includes("operations")) script("operations", "--build");
kubectl([
  "wait",
  "-n",
  "monitoring",
  "deployment",
  "--all",
  "--for=condition=Available",
  "--timeout=180s",
]);
await waitFor("Projects", () => responds(3300, "/health/ready", ""));
console.log(
  "PulseOps projects http://127.0.0.1:3300   CampusFlow http://127.0.0.1:3210",
);
const ports = [
  ["operations", 3400, 8080, "/", "PulseOps · Operations"],
  ["grafana", 3310, 3000, "/api/health", "database"],
];
await Promise.all(
  ports.map(async ([app, port, target, path, marker]) => {
    if (await responds(port, path, marker))
      console.log(app + " already running at http://127.0.0.1:" + port);
    else await serve(app, port, target);
  }),
);
