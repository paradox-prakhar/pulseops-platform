import "./run.mjs";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
export const cluster = "pulseops-local",
  context = "kind-" + cluster,
  node = cluster + "-control-plane",
  ns = "campusflow-dev";
export const config = resolve(".local/pulseops-local.yaml");
const identity = resolve(".local/pulseops-local.json");
const binary = (name) =>
  existsSync(".local/" + name + ".exe")
    ? resolve(".local/" + name + ".exe")
    : name;
const runtime = {
  ...process.env,
  KUBECONFIG: config,
  KIND_EXPERIMENTAL_PROVIDER: "docker",
};
export function run(file, args, input) {
  try {
    return execFileSync(file, args, {
      encoding: "utf8",
      env: runtime,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 16 * 1024 * 1024,
      input,
    }).trim();
  } catch (err) {
    throw Error(
      file +
        " " +
        args[0] +
        " failed. " +
        (input
          ? "Check the supplied manifest"
          : (err.stderr || err.message).slice(-900)),
    );
  }
}
export const docker = (...args) => run("docker", args);
export const kind = (...args) => run(binary("kind"), args);
export const kubectl = (args, input) =>
  run(
    "kubectl",
    [
      "--kubeconfig",
      config,
      "--context",
      context,
      "--request-timeout=180s",
      ...args,
    ],
    input,
  );
export const helm = (...args) =>
  run(binary("helm"), [
    "--kubeconfig",
    config,
    "--kube-context",
    context,
    ...args,
  ]);
export const json = (...args) => JSON.parse(kubectl([...args, "-o", "json"]));
export const apply = (resource) =>
  kubectl(
    ["apply", "--server-side", "--field-manager=pulseops-bootstrap", "-f", "-"],
    JSON.stringify(resource),
  );
export function localEngine() {
  const endpoint = docker(
    "context",
    "inspect",
    "--format",
    "{{.Endpoints.docker.Host}}",
  );
  if (
    process.env.DOCKER_HOST ||
    ![
      "npipe:////./pipe/dockerDesktopLinuxEngine",
      "npipe:////./pipe/docker_engine",
      "unix:///var/run/docker.sock",
      "unix://" + process.env.HOME + "/.docker/desktop/docker.sock",
    ].includes(endpoint) ||
    docker("info", "--format", "{{.OSType}}") !== "linux"
  )
    throw Error("Use the local Linux Docker engine");
}
function fingerprint() {
  const id = docker("inspect", "--format", "{{.Id}}", node);
  const hash = createHash("sha256").update(readFileSync(config)).digest("hex");
  return JSON.stringify({ id, hash });
}
export function guard() {
  localEngine();
  if (
    !existsSync(identity) ||
    !existsSync(config) ||
    readFileSync(identity, "utf8") !== fingerprint()
  )
    throw Error("Unrecognized cluster or kubeconfig. No changes made.");
  const view = json("config", "view", "--minify");
  if (
    view["current-context"] !== context ||
    view.clusters[0]?.name !== context ||
    !/^https:\/\/127\.0\.0\.1:\d+$/.test(view.clusters[0].cluster.server)
  )
    throw Error("Refusing unexpected context");
  const nodes = json("get", "nodes").items;
  if (nodes.length !== 1 || nodes[0].metadata.name !== node)
    throw Error("Unexpected node inventory");
}
export function create() {
  localEngine();
  mkdirSync(".local", { recursive: true });
  if (!existsSync(identity)) {
    if (
      existsSync(config) ||
      kind("get", "clusters").split(/\s+/).includes(cluster)
    )
      throw Error("An unrecognized cluster or config already exists");
    console.log("Creating dedicated single-node cluster");
    kind(
      "create",
      "cluster",
      "--name",
      cluster,
      "--config",
      "infra/kind/local.yaml",
      "--kubeconfig",
      config,
      "--image",
      "kindest/node:v1.35.0@sha256:452d707d4862f52530247495d180205e029056831160e22870e37e3f6c1ac31f",
      "--wait",
      "180s",
    );
    writeFileSync(identity, fingerprint(), { flag: "wx", mode: 0o600 });
  }
  guard();
  for (const name of [
    "pulseops-system",
    ns,
    "campusflow-staging",
    "campusflow-demo-prod",
    "monitoring",
    "argocd",
  ]) {
    apply({
      apiVersion: "v1",
      kind: "Namespace",
      metadata: { name, labels: { "pulseops.local/managed": "true" } },
    });
  }
  console.log(kubectl(["get", "nodes"]));
}
if (process.argv[2] === "--create-local") create();
