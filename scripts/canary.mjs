import { guard, kubectl, json, apply, ns } from "./local-cluster.mjs";
import { forward } from "./forward.mjs";
import { assess } from "./risk.mjs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
guard();
const fault = process.argv.includes("--fault");
const run = randomBytes(8).toString("hex"),
  name = "canary-" + run;
const image = json("get", "deployment", "campusflow", "-n", ns).spec.template
  .spec.containers[0].image;
assert.match(image, /^docker\.io\/library\/campusflow@sha256:[a-f0-9]{64}$/);
const approval = json("get", "application", "campusflow", "-n", "argocd");
assert.equal(approval.status.sync.status, "Synced");
assert.equal(approval.status.health.status, "Healthy");
const stable = "http://127.0.0.1:3210";
const token = readFileSync(".local/alert-token", "utf8");
async function post(url, body, receiver = false) {
  for (let attempt = 0; attempt < 3; attempt++)
    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "error",
        headers: {
          connection: "close",
          "content-type": "application/json",
          ...(receiver ? { authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw Error("Evidence endpoint returned " + res.status);
      await res.text();
      return;
    } catch (err) {
      if (attempt === 2) throw err;
      await delay(500);
    }
}
async function sample(base) {
  const start = performance.now();
  try {
    const r = await fetch(base + "/api/canteens", {
      signal: AbortSignal.timeout(2500),
    });
    const menu = await r.json();
    return {
      ok: r.ok && Array.isArray(menu) && menu.length > 0,
      ms: performance.now() - start,
    };
  } catch {
    return { ok: false, ms: performance.now() - start };
  }
}
const checkStable = async () => {
  for (let i = 0; i < 3; i++)
    assert(
      (await sample(stable)).ok,
      "Stable verification failed. Escalate to the local operator.",
    );
};
await checkStable();

const labels = { app: "pulseops-canary" };
const devPolicy = (name, app, access) =>
  apply({
    apiVersion: "networking.k8s.io/v1",
    kind: "NetworkPolicy",
    metadata: { namespace: ns, name },
    spec: { podSelector: { matchLabels: { app } }, ...access },
  });
devPolicy("canary-isolated", "pulseops-canary", {
  policyTypes: ["Ingress", "Egress"],
  ingress: [],
  egress: [
    {
      to: [
        {
          namespaceSelector: {
            matchLabels: { "kubernetes.io/metadata.name": "kube-system" },
          },
          podSelector: { matchLabels: { "k8s-app": "kube-dns" } },
        },
      ],
      ports: [
        { port: 53, protocol: "UDP" },
        { port: 53, protocol: "TCP" },
      ],
    },
    {
      to: [{ podSelector: { matchLabels: { app: "campus-db" } } }],
      ports: [{ port: 5432, protocol: "TCP" }],
    },
  ],
});
devPolicy("canary-query", "campus-db", {
  policyTypes: ["Ingress"],
  ingress: [
    {
      from: [{ podSelector: { matchLabels: labels } }],
      ports: [{ port: 5432, protocol: "TCP" }],
    },
  ],
});
// A bounded test replica has no Service, no API token and no real incoming customer traffic.
const container = {
  name: "candidate",
  image,
  imagePullPolicy: "Never",
  env: [
    { name: "CAMPUS_PORT", value: "3200" },
    { name: "CAMPUS_DB_HOST", value: fault ? "127.0.0.1:1" : "campus-db:5432" },
    {
      name: "CAMPUS_DB_PASSWORD",
      valueFrom: {
        secretKeyRef: { name: "campus-runtime", key: "CAMPUS_DB_PASSWORD" },
      },
    },
  ],
  securityContext: {
    allowPrivilegeEscalation: false,
    readOnlyRootFilesystem: true,
    capabilities: { drop: ["ALL"] },
  },
  resources: {
    requests: { cpu: "75m", memory: "128Mi" },
    limits: { cpu: "500m", memory: "320Mi" },
  },
  readinessProbe: {
    httpGet: { path: "/health/live", port: 3200 },
    periodSeconds: 2,
  },
};
const job = {
  apiVersion: "batch/v1",
  kind: "Job",
  metadata: { name, namespace: ns },
  spec: {
    activeDeadlineSeconds: 150,
    backoffLimit: 0,
    ttlSecondsAfterFinished: 30,
    template: {
      metadata: { labels },
      spec: {
        restartPolicy: "Never",
        automountServiceAccountToken: false,
        securityContext: {
          runAsNonRoot: true,
          runAsUser: 1000,
          seccompProfile: { type: "RuntimeDefault" },
        },
        containers: [container],
      },
    },
  },
};
apply(job);
let candidate, alerts, receiver;
try {
  receiver = await forward("monitoring", "deployment/operations", 8080);
  const ops = receiver.base;
  const journal = async () =>
    (
      await fetch(ops + "/incidents", { headers: { connection: "close" } })
    ).json();
  kubectl([
    "wait",
    "-n",
    ns,
    "--for=condition=Ready",
    "pod",
    "-l",
    "job-name=" + name,
    "--timeout=60s",
  ]);
  candidate = await forward(ns, "job/" + name, 3200);
  const started = new Date().toISOString();
  for (const share of [5, 25, 50, 100]) {
    const control = [],
      trial = [];
    // Each stage routes exactly 100 test requests. Additional control probes keep a baseline at 100%.
    for (let i = 0; i < 5; i++) control.push(await sample(stable));
    for (let i = 0; i < 100; i++) {
      const isCandidate = (i * 37) % 100 < share;
      const result = await sample(isCandidate ? candidate.base : stable);
      (isCandidate ? trial : control).push(result);
    }
    const pod = json("get", "pods", "-n", ns, "-l", "job-name=" + name)
      .items[0];
    const ready = await fetch(candidate.base + "/health/ready", {
      signal: AbortSignal.timeout(4000),
    }).then(
      (r) => r.ok,
      () => false,
    );
    const result = assess({
      candidate: trial,
      control,
      restarts: pod?.status?.containerStatuses?.[0]?.restartCount,
      ready,
    });
    console.log(run, share + "%", result);
    await post(ops + "/stage", { run, share, ...result }, true);
    if (result.verdict === "BLOCK")
      throw Error(
        "Insufficient evidence or unstable control. Release blocked.",
      );
    if (result.verdict === "ABORT") {
      candidate.close();
      alerts = await forward("monitoring", "deployment/alertmanager", 9093);
      const payload = {
        labels: {
          alertname: "CampusCanaryFailed",
          job: "campusflow",
          run,
          severity: "warning",
        },
        startsAt: started,
      };
      await post(alerts.base + "/api/v2/alerts", [payload]);
      await checkStable();
      for (let i = 0; ; i++) {
        const incidents = await journal();
        if (incidents.some((a) => a.key === run)) break;
        if (i > 40) throw Error("Alert delivery failed. Check Alertmanager.");
        await delay(1000);
      }
      await post(
        ops + "/verified/" + run,
        { stable: 3, candidateTraffic: 0 },
        true,
      );
      await post(alerts.base + "/api/v2/alerts", [
        { ...payload, endsAt: new Date().toISOString() },
      ]);
      const record = (await journal()).find((a) => a.key === run);
      assert.equal(record.state, "CLOSED");
      assert.equal(record.events.length, 6);
      console.log(
        "Verified stable route, Alertmanager delivery and six-state incident timeline",
        run,
      );
      if (!fault) throw Error("Candidate rejected");
      break;
    }
    if (fault) throw Error("Fault was not caught at the first stage");
  }
} finally {
  candidate?.close();
  alerts?.close();
  receiver?.close();
  // Stop only this generated drill Job, verifying its original name and selector.
  const current = json("get", "job", name, "-n", ns);
  if (
    current.metadata.name === name &&
    /^canary-[0-9a-f]{16}$/.test(name) &&
    current.spec.template.metadata.labels.app === labels.app
  )
    kubectl(["delete", "job", name, "-n", ns, "--wait=false"]);
}
