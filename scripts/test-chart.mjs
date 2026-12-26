import "./run.mjs";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const chart = "infra/helm/campusflow";
const helm = existsSync(".local/helm.exe") ? ".local/helm.exe" : "helm";
function render(...args) {
  const r = spawnSync(helm, args, { encoding: "utf8", windowsHide: true });
  if (r.error) throw r.error;
  return r;
}
const lint = render("lint", chart, "--namespace", "campusflow-dev", "--strict");
assert.equal(lint.status, 0, lint.stdout + lint.stderr);
for (const namespace of [
  "campusflow-dev",
  "campusflow-staging",
  "campusflow-demo-prod",
]) {
  const result = render(
    "template",
    "campusflow",
    chart,
    "--namespace",
    namespace,
  );
  assert.equal(result.status, 0, result.stderr);
  for (const text of [
    "kind: Deployment",
    "kind: ServiceAccount",
    "kind: ResourceQuota",
    "kind: NetworkPolicy",
    "kind: RoleBinding",
    "startupProbe:",
    "readinessProbe:",
    "livenessProbe:",
    "runAsNonRoot: true",
    "secretKeyRef:",
  ])
    assert(result.stdout.includes(text), text);
  assert(
    !/kind: (ClusterRole|Secret)|hostPath:|privileged: true|NodePort/.test(
      result.stdout,
    ),
  );
}
for (const args of [
  ["--namespace", "default"],
  ["--namespace", "campusflow-dev", "--set", "image=other"],
  ["--namespace", "campusflow-dev", "--set", "databaseSecret=other"],
]) {
  const denied = render("template", "campusflow", chart, ...args);
  assert.notEqual(denied.status, 0);
  assert.match(denied.stderr, /approved CampusFlow namespace|Only the/);
}
console.log(
  "PASS: offline Helm lint, three workload namespaces, probes, quota, isolation and denied namespace, image and secret changes",
);
