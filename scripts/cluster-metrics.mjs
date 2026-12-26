import {
  guard,
  apply,
  node,
  ns,
  kubectl,
  json,
  docker,
} from "./local-cluster.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
guard();
const source = readFileSync(".local/metrics.yaml", "utf8");
if (
  createHash("sha256").update(source).digest("hex") !==
  "ff64d1a13b9ac3b0635f0dd985815fb44c23eed4706c04e5db1daadf6bc0a83b"
)
  throw Error("Use the original metrics-server v0.8.0 components.yaml");
const namespace = "kube-system",
  name = "metrics-local-serving";
const ip = json("get", "node", node).status.addresses.find(
  (a) => a.type === "InternalIP",
).address;
const crt = docker("exec", node, "cat", "/var/lib/kubelet/pki/kubelet.crt");
apply({
  apiVersion: "v1",
  kind: "ConfigMap",
  metadata: { namespace, name: "kind-kubelet-ca" },
  data: { "cert.pem": crt },
});
if (!kubectl(["get", "secret", name, "-n", namespace, "--ignore-not-found"])) {
  const host = "metrics-server.kube-system.svc";
  const pem = docker(
    "run",
    "--rm",
    "--network",
    "none",
    "--entrypoint",
    "openssl",
    "campusflow-migrate:local",
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-subj",
    "/CN=" + host,
    "-addext",
    "subjectAltName=DNS:" + host,
    "-days",
    "365",
    "-keyout",
    "-",
    "-out",
    "-",
  );
  const data = {};
  for (const [key, kind] of [
    ["tls.crt", "CERTIFICATE"],
    ["tls.key", "PRIVATE KEY"],
  ]) {
    const match = pem.match(
      new RegExp(
        "-----BEGIN " + kind + "-----[\\s\\S]+?-----END " + kind + "-----",
      ),
    );
    if (!match) throw Error("TLS material missing");
    data[key] = Buffer.from(match[0] + "\n").toString("base64");
  }
  apply({
    apiVersion: "v1",
    kind: "Secret",
    metadata: { namespace, name },
    type: "kubernetes.io/tls",
    data,
  });
}
const bundle = kubectl([
  "get",
  "secret",
  name,
  "-n",
  namespace,
  "-o",
  "jsonpath={.data.tls\\.crt}",
]);
const manifest = source
  .replace("insecureSkipTLSVerify: true", "caBundle: " + bundle)
  .replace(
    "      containers:",
    `      hostAliases:
        - ip: "${ip}"
          hostnames: [${node}]
      containers:`,
  )
  .replace(
    "        - --cert-dir=/tmp",
    `        - --tls-cert-file=/server/tls.crt
        - --tls-private-key-file=/server/tls.key
        - --kubelet-certificate-authority=/trust/cert.pem`,
  )
  .replace("InternalIP,ExternalIP,Hostname", "Hostname")
  .replace(
    "        volumeMounts:",
    `        volumeMounts:
        - {name: trust, mountPath: /trust, readOnly: true}
        - {name: serving, mountPath: /server, readOnly: true}`,
  )
  .replace(
    "      volumes:",
    `      volumes:
      - {name: trust, configMap: {name: kind-kubelet-ca}}
      - {name: serving, secret: {secretName: metrics-local-serving}}`,
  );
console.log(kubectl(["apply", "-f", "-"], manifest));
console.log(
  kubectl([
    "rollout",
    "status",
    "deployment/metrics-server",
    "-n",
    namespace,
    "--timeout=120s",
  ]),
);
kubectl([
  "wait",
  "--for=condition=Available",
  "apiservice/v1beta1.metrics.k8s.io",
  "--timeout=90s",
]);
console.log(kubectl(["top", "pods", "-n", ns]));
