import {
  guard,
  helm,
  kubectl,
  json,
  apply,
  run,
  node,
  docker,
  ns,
} from "./local-cluster.mjs";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const repo = resolve(".local/approved-releases.git");
const bundleFile = resolve(".local/release.bundle");
const git = (args, input) =>
  run(
    "git",
    [
      "--git-dir",
      repo,
      "-c",
      "user.name=PulseOps local operator",
      "-c",
      "user.email=operator@pulseops.test",
      ...args,
    ],
    input,
  );
const namespace = "argocd";
guard();
const image = existsSync(".local/kind-image.txt")
  ? readFileSync(".local/kind-image.txt", "utf8").trim()
  : readFileSync("infra/helm/campusflow/values.yaml", "utf8").match(
      /^image: (docker\.io\/library\/campusflow@sha256:[a-f0-9]{64})$/m,
    )?.[1];
if (!/^docker\.io\/library\/campusflow@sha256:[a-f0-9]{64}$/.test(image))
  throw Error("Pin the local workload by digest first");
docker("exec", node, "crictl", "inspecti", image);
const docs = helm(
  "template",
  "campusflow",
  "infra/helm/campusflow",
  "--namespace",
  ns,
  "--set-string",
  "image=" + image,
).split(/^---$/m);
const desired = docs.find((doc) => /^kind: Deployment$/m.test(doc));
if (!desired || !desired.includes(image))
  throw Error("Missing pinned deployment");
const candidate = hash(desired);
const marker = "campus-approved-" + candidate.slice(0, 48);
const render = desired.replace(
  "    pulseops.local/recovery:",
  '    pulseops.local/approved: "' +
    candidate +
    '"\n    pulseops.local/recovery:',
);
function existing() {
  return kubectl([
    "get",
    "configmap",
    marker,
    "-n",
    namespace,
    "--ignore-not-found",
    "-o",
    "name",
  ]);
}
function approve() {
  if (process.argv[3] !== candidate)
    throw Error("Approval must match the current rendered deployment hash");
  if (existing())
    throw Error(
      "Approval already consumed. Use reconcile to retry the same revision.",
    );
  if (!existsSync(repo))
    run("git", ["init", "--bare", "--initial-branch=main", repo]);
  const blob = git(["hash-object", "-w", "--stdin"], render);
  const tree = git(["mktree"], "100644 blob " + blob + "\tdeployment.yaml\n");
  const root = git(["mktree"], "040000 tree " + tree + "\tdev\n");
  const prior = git([
    "for-each-ref",
    "--format=%(objectname)",
    "refs/heads/main",
  ]);
  const revision = git([
    "commit-tree",
    root,
    ...(prior ? ["-p", prior] : []),
    "-m",
    "Approved local CampusFlow " + candidate,
  ]);
  git(["update-ref", "refs/heads/main", revision, prior || "0".repeat(40)]);
  git(["bundle", "create", bundleFile, "refs/heads/main"]);
  const bundle = readFileSync(bundleFile);
  if (bundle.length > 700000)
    throw Error("Local Git bundle exceeds the development limit");
  const record = {
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: { name: marker, namespace },
    immutable: true,
    data: { candidate, revision, image, checksum: hash(bundle) },
  };
  kubectl(["create", "-f", "-"], JSON.stringify(record));
  console.log("Approved", revision);
}
async function reconcile() {
  const record = json("get", "cm", marker, "-n", namespace).data;
  const bundle = readFileSync(bundleFile);
  const head = git(["rev-parse", "refs/heads/main"]);
  if (
    hash(bundle) !== record.checksum ||
    record.candidate !== candidate ||
    record.image !== image ||
    record.revision !== head ||
    git(["show", head + ":dev/deployment.yaml"]) !== render.trim()
  )
    throw Error("Approval or repository drift");
  apply({
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: { name: "campus-git-source", namespace },
    binaryData: { "release.bundle": bundle.toString("base64") },
  });
  const repoManifest = readFileSync("infra/gitops/repo.yaml", "utf8").replace(
    "BUNDLE_HASH",
    record.checksum,
  );
  console.log(kubectl(["apply", "-f", "-"], repoManifest));
  console.log(
    kubectl([
      "rollout",
      "status",
      "deployment/campus-git",
      "-n",
      namespace,
      "--timeout=90s",
    ]),
  );
  const app = readFileSync("infra/gitops/application.yaml", "utf8").replace(
    "targetRevision: main",
    'targetRevision: "' + head + '"',
  );
  console.log(kubectl(["apply", "-f", "-"], app));
  kubectl([
    "annotate",
    "application",
    "campusflow",
    "-n",
    namespace,
    "argocd.argoproj.io/refresh=hard",
    "--overwrite",
  ]);
  for (let i = 0; i < 38; i++) {
    await delay(3000);
    const state = json(
      "get",
      "application",
      "campusflow",
      "-n",
      namespace,
    ).status;
    if (i % 6 === 0)
      console.log(
        state?.sync?.status,
        state?.health?.status,
        state?.conditions?.[0]?.message?.slice(0, 400) ||
          state?.operationState?.message?.slice(0, 400),
      );
    if (
      state?.sync?.status === "Synced" &&
      state.sync.revision === head &&
      state.health?.status === "Healthy"
    ) {
      const live = json("get", "deployment", "campusflow", "-n", ns);
      assert.equal(
        live.metadata.annotations["pulseops.local/approved"],
        candidate,
      );
      assert.equal(live.spec.template.spec.containers[0].image, image);
      assert((await fetch("http://127.0.0.1:3210/health/ready")).ok);
      console.log(
        "PASS: live Argo CD revision, approved digest and ingress",
        head,
      );
      return;
    }
  }
  throw Error("Argo CD did not reconcile the approved revision");
}
switch (process.argv[2]) {
  case "candidate":
    console.log(candidate);
    break;
  case "approve":
    approve();
    break;
  case "reconcile":
    await reconcile();
    break;
  default:
    throw Error("Use candidate, approve <hash> or reconcile");
}
