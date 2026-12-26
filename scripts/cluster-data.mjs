import { apply, guard, helm, kubectl, ns, json } from "./local-cluster.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pin } from "./cluster-candidate.mjs";
guard();
const path = ".local/kind-campus.json";
if (!existsSync(path)) {
  if (
    kubectl([
      "get",
      "secret",
      "campus-bootstrap",
      "-n",
      ns,
      "--ignore-not-found",
    ]) ||
    kubectl(["get", "pvc", "-n", ns, "-o", "name"])
  )
    throw Error("Missing original credentials for existing cluster data");
  const key = (n = 32) => randomBytes(n).toString("hex");
  writeFileSync(
    path,
    JSON.stringify({
      CAMPUS_ADMIN_PASSWORD: key(),
      CAMPUS_DB_PASSWORD: key(),
      COMMONS_PASSWORD: key(10),
      LIBRARY_PASSWORD: key(10),
    }),
    { flag: "wx", mode: 0o600 },
  );
}
const creds = JSON.parse(readFileSync(path, "utf8"));
for (const [name, entries] of [
  ["campus-bootstrap", creds],
  ["campus-runtime", { CAMPUS_DB_PASSWORD: creds.CAMPUS_DB_PASSWORD }],
]) {
  apply({
    apiVersion: "v1",
    kind: "Secret",
    metadata: { namespace: ns, name },
    immutable: true,
    data: Object.fromEntries(
      Object.entries(entries).map(([k, v]) => [
        k,
        Buffer.from(v).toString("base64"),
      ]),
    ),
  });
}
writeFileSync(
  ".local/kind-staff.txt",
  "commons@campus.test    " +
    creds.COMMONS_PASSWORD +
    "\nlibrary@campus.test    " +
    creds.LIBRARY_PASSWORD +
    "\n",
  { mode: 0o600 },
);
const ingress = "pulseops-ingress";
apply({ apiVersion: "v1", kind: "Namespace", metadata: { name: ingress } });
console.log(kubectl(["apply", "-f", "infra/kind/ingress.yaml"]));
console.log(
  helm(
    "upgrade",
    "--install",
    "campus-data",
    "infra/helm/campus-data",
    "--namespace",
    ns,
    "--wait",
    "--timeout",
    "4m",
  ),
);
console.log(json("get", "pvc", "-n", ns).items.map((p) => p.status.phase));
pin();
