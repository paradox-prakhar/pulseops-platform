import { guard, kubectl } from "./local-cluster.mjs";
import { ensureImage } from "./cluster-images.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
guard();
const raw = readFileSync(".local/argo-core.yaml", "utf8");
if (
  createHash("sha256").update(raw).digest("hex") !==
  "4ef58c3726ada9932de025ac6891cf473e2aefacfbf4d70b63a44f287947094f"
)
  throw Error("Expected official v3.6.7 core-install.yaml");
for (const image of ["quay.io/argoproj/argocd:v3.6.7", "redis:8-alpine"])
  await ensureImage(image);
const docs = raw
  .split(/^---\s*$/m)
  .filter(
    (d) =>
      !/^kind: ClusterRole(Binding)?$/m.test(d) &&
      !/^  name: argocd-applicationset-controller/m.test(d),
  );
const manifest = docs
  .join("\n---\n")
  .replaceAll("imagePullPolicy: Always", "imagePullPolicy: Never")
  .replaceAll(
    "public.ecr.aws/docker/library/redis:8.10.1-alpine",
    "redis:8-alpine",
  )
  .replace(
    /^  name: argocd-cm$/m,
    `  name: argocd-cm
data:
  timeout.reconciliation: 30s
  timeout.reconciliation.jitter: 5s
  resource.inclusions: |
    - apiGroups: ["apps"]
      kinds: ["Deployment"]
      clusters: ["https://kubernetes.default.svc"]
  resource.respectRBAC: "strict"`,
  );
if (/^kind: ClusterRole/m.test(manifest))
  throw Error("Refusing cluster-wide controller grants");
console.log(
  kubectl(["apply", "-n", "argocd", "--server-side", "-f", "-"], manifest),
);
kubectl([
  "wait",
  "--for=condition=Established",
  "crd/applications.argoproj.io",
  "crd/appprojects.argoproj.io",
  "--timeout=60s",
]);
console.log(kubectl(["apply", "-f", "infra/gitops/controller.yaml"]));
