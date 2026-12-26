import { apply, guard, kubectl } from "./local-cluster.mjs";
import { ensureImage } from "./cluster-images.mjs";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
guard();
const namespace = "monitoring";
const local = (app) => ({ podSelector: { matchLabels: { app } } });
const from = (app, ns) => ({
  ...local(app),
  namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": ns } },
});
const meta = (name) => ({ name, namespace });
const path = ".local/alert-token";
if (!existsSync(path)) {
  if (
    kubectl([
      "get",
      "secret",
      "alert-auth",
      "-n",
      namespace,
      "--ignore-not-found",
      "-o",
      "name",
    ])
  )
    throw Error("Restore the local alert credential first.");
  writeFileSync(path, randomBytes(32).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
}
apply({
  apiVersion: "v1",
  kind: "Secret",
  metadata: meta("alert-auth"),
  immutable: true,
  data: { token: readFileSync(path).toString("base64") },
});
const stack = [
  [
    "loki",
    "grafana/loki:3.5.5",
    [3100],
    "loki.yaml",
    ["-config.file=/config/loki.yaml"],
    10001,
    384,
    [local("alloy"), local("grafana"), local("operations")],
  ],
  [
    "tempo",
    "grafana/tempo:2.8.2",
    [3200, 4318],
    "tempo.yaml",
    ["-config.file=/config/tempo.yaml"],
    10001,
    384,
    [local("alloy"), local("grafana"), local("operations")],
  ],
  [
    "alloy",
    "grafana/alloy:v1.10.2",
    [4318],
    "local.alloy",
    [
      "run",
      "--storage.path=/data/alloy",
      "--disable-reporting",
      "/config/local.alloy",
    ],
    1000,
    320,
    [from("campusflow", "campusflow-dev")],
  ],
  [
    "alertmanager",
    "prom/alertmanager:v0.28.1",
    [9093],
    "alerts.yaml",
    [
      "--config.file=/config/alerts.yaml",
      "--storage.path=/data",
      "--cluster.listen-address=",
    ],
    65534,
    128,
    [local("prometheus"), local("operations")],
  ],
];
for (const [name, image, ports, file, args, user, size, allowed] of stack) {
  await ensureImage(image);
  const metadata = meta(name),
    labels = { app: name };
  const content = readFileSync("infra/monitoring/" + file, "utf8");
  apply({
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata,
    data: { [file]: content },
  });
  apply({
    apiVersion: "v1",
    kind: "Service",
    metadata,
    spec: {
      selector: labels,
      ports: ports.map((port) => ({ name: "tcp-" + port, port })),
    },
  });
  apply({
    apiVersion: "networking.k8s.io/v1",
    kind: "NetworkPolicy",
    metadata,
    spec: {
      podSelector: { matchLabels: labels },
      policyTypes: ["Ingress"],
      ingress: [
        {
          from: allowed,
          ports: ports.map((port) => ({ port, protocol: "TCP" })),
        },
      ],
    },
  });
  const volumes = [
    { name: "settings", configMap: { name } },
    { name: "data", emptyDir: { sizeLimit: "768Mi" } },
  ];
  const volumeMounts = [
    { name: "settings", mountPath: "/config", readOnly: true },
    { name: "data", mountPath: "/data" },
  ];
  if (name === "alertmanager") {
    volumes.push({ name: "auth", secret: { secretName: "alert-auth" } });
    volumeMounts.push({ name: "auth", mountPath: "/auth", readOnly: true });
  }
  const container = {
    name,
    image,
    args,
    imagePullPolicy: "Never",
    volumeMounts,
    workingDir: "/data",
    env: [
      { name: "GOMAXPROCS", value: "2" },
      { name: "GOMEMLIMIT", value: Math.round(size * 0.75) + "MiB" },
    ],
    securityContext: {
      allowPrivilegeEscalation: false,
      capabilities: { drop: ["ALL"] },
    },
    resources: {
      requests: { cpu: "25m", memory: "64Mi" },
      limits: { cpu: "500m", memory: size + "Mi" },
    },
    readinessProbe: {
      periodSeconds: 5,
      timeoutSeconds: 3,
      ...(name === "alloy"
        ? { tcpSocket: { port: 4318 } }
        : {
            httpGet: {
              path: name === "alertmanager" ? "/-/ready" : "/ready",
              port: ports[0],
            },
          }),
    },
  };
  apply({
    apiVersion: "apps/v1",
    kind: "Deployment",
    metadata,
    spec: {
      replicas: 1,
      selector: { matchLabels: labels },
      template: {
        metadata: {
          labels,
          annotations: {
            "pulseops.local/config": createHash("sha256")
              .update(content)
              .digest("hex"),
          },
        },
        spec: {
          automountServiceAccountToken: false,
          securityContext: {
            runAsUser: user,
            runAsNonRoot: true,
            fsGroup: user,
            seccompProfile: { type: "RuntimeDefault" },
          },
          volumes,
          containers: [container],
        },
      },
    },
  });
  console.log("Configured", name);
}
apply({
  apiVersion: "networking.k8s.io/v1",
  kind: "NetworkPolicy",
  metadata: { namespace: "campusflow-dev", name: "campus-otlp" },
  spec: {
    ...local("campusflow"),
    policyTypes: ["Egress"],
    egress: [
      {
        to: [from("alloy", "monitoring")],
        ports: [{ port: 4318, protocol: "TCP" }],
      },
    ],
  },
});
for (const [name] of stack)
  console.log(
    kubectl([
      "rollout",
      "status",
      "-n",
      namespace,
      "deployment/" + name,
      "--timeout=100s",
    ]),
  );
