import { guard, kubectl, json, ns, apply } from "./local-cluster.mjs";
import { withAgent } from "./cluster-agent.mjs";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
guard();
const deployment = json("get", "deploy", "campusflow", "-n", ns);
const image = deployment.spec.template.spec.containers[0].image;
assert.match(image, /^docker\.io\/library\/campusflow@sha256:[a-f0-9]{64}$/);
for (const probe of ["livenessProbe", "readinessProbe", "startupProbe"])
  assert(deployment.spec.template.spec.containers[0][probe]);
assert.equal(
  json("get", "quota", "campus-budget", "-n", ns).status.hard.pods,
  "8",
);
assert.equal(
  json("get", "pvc", "storage-campus-db-0", "-n", ns).status.phase,
  "Bound",
);
// New pods have no CPU baseline until Metrics Server collects two samples.
for (let i = 0; ; i++) {
  const metrics =
    json("get", "hpa", "campusflow", "-n", ns).status?.currentMetrics ?? [];
  if (
    metrics.some(
      (m) =>
        m.resource?.name === "cpu" &&
        Number.isFinite(m.resource.current?.averageUtilization),
    )
  )
    break;
  if (i === 24) throw Error("No CPU utilization after waiting for HPA samples");
  await delay(4000);
}
await withAgent(async (request) => {
  await request("status", 401, false);
  await request("deploy", 404);
  await request("restore-one", 400, true, "{}");
  await request("restore-one", 409);
  const state = await request("status");
  assert(
    state.ready > 0 &&
      state.updated === state.desired &&
      state.observed &&
      state.image === image,
  );
  assert(Array.isArray(await request("events")));
});
for (const [verb, resource, namespace, allow] of [
  ["get", "deployments/campusflow", ns, true],
  ["get", "secrets", ns, false],
  ["get", "deployments/campusflow", "campusflow-staging", false],
  ["patch", "deployments/campusflow", ns, false],
  ["create", "pods", ns, false],
]) {
  const review = JSON.parse(
    kubectl(
      ["create", "-f", "-", "-o", "json"],
      JSON.stringify({
        apiVersion: "authorization.k8s.io/v1",
        kind: "SubjectAccessReview",
        spec: {
          user: "system:serviceaccount:pulseops-system:pulseops-agent",
          groups: [
            "system:serviceaccounts",
            "system:serviceaccounts:pulseops-system",
            "system:authenticated",
          ],
          resourceAttributes: {
            namespace,
            group: resource.startsWith("deployments") ? "apps" : "",
            resource: resource.split("/")[0],
            name: resource.split("/")[1],
            verb,
          },
        },
      }),
    ),
  );
  assert.equal(review.status.allowed, allow);
}
console.log(
  "PASS: restricted agent status, unauthorized token, recovery guard, RBAC, probes, PVC, HPA and quota",
);
const test = "policy-" + randomUUID().slice(0, 8);
const check = `const net=require('net');function probe(host,port){return new Promise(r=>{const s=net.connect(port,host);s.on('connect',()=>{s.destroy();r('open')});s.on('error',e=>r(e.code));s.setTimeout(2400,()=>{s.destroy();r('timeout')})})}
;(async()=>{const ok=await probe('campus-mail',1025),blocked=await probe('campus-db',5432),ingress=await probe('campusflow',3210);console.log(ok,blocked,ingress);process.exit(ok==='open'&&[blocked,ingress].every(x=>['timeout','ECONNREFUSED','EHOSTUNREACH','ETIMEDOUT'].includes(x))?0:1)})()`;
apply({
  apiVersion: "batch/v1",
  kind: "Job",
  metadata: { namespace: ns, name: test },
  spec: {
    ttlSecondsAfterFinished: 60,
    backoffLimit: 0,
    activeDeadlineSeconds: 35,
    template: {
      spec: {
        automountServiceAccountToken: false,
        restartPolicy: "Never",
        containers: [
          {
            name: "policy",
            image: "node:24-bookworm-slim",
            imagePullPolicy: "Never",
            command: ["node", "-e", check],
            securityContext: {
              runAsUser: 1000,
              runAsNonRoot: true,
              allowPrivilegeEscalation: false,
              capabilities: { drop: ["ALL"] },
            },
          },
        ],
      },
    },
  },
});
for (let i = 0; i < 20; i++) {
  const job = json("get", "job", test, "-n", ns);
  if (job.status.succeeded || job.status.failed) {
    console.log(
      "Network policy (mail, database, workload)",
      kubectl(["logs", "job/" + test, "-n", ns]),
    );
    assert(job.status.succeeded);
    break;
  }
  if (i === 19) throw Error("Policy job timeout");
  await delay(1000);
}
const base = "http://127.0.0.1:3210";
assert.equal((await fetch(base + "/health/ready")).status, 200);
const creds = JSON.parse(readFileSync(".local/kind-campus.json", "utf8"));
const email = "qa-" + randomUUID() + "@example.test",
  password = randomUUID();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const student = await browser.newPage({
    viewport: { width: 390, height: 850 },
  });
  const staff = await browser.newPage();
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).click({ timeout: 10000 });
  async function login(p, user, pw, register = false) {
    const d = p.getByRole("dialog");
    await d.getByLabel("Email", { exact: true }).fill(user);
    await d.getByLabel("Password", { exact: true }).fill(pw);
    await click(d, register ? "Create student account" : "Sign in");
  }
  for (const page of [student, staff]) {
    page.setDefaultTimeout(12000);
    await page.goto(base);
    await page.getByRole("heading", { name: "The Commons" }).waitFor();
    await click(page, "Sign in");
  }
  await click(student, "Create student account");
  await login(student, email, password, true);
  await expect(
    student.getByRole("link", { name: "Campus Mailpit" }),
  ).toHaveAttribute("href", "http://127.0.0.1:8036");
  const inbox = "http://127.0.0.1:8036/api/v1/";
  const mail = (await (await fetch(inbox + "messages")).json()).messages.find(
    (m) => m.To.some((t) => t.Address === email),
  );
  const link = (
    await (await fetch(inbox + "message/" + mail.ID)).json()
  ).Text.trim()
    .split("\n")
    .at(-1);
  assert(link.startsWith(base + "/#verify="));
  await student.goto(link);
  await student.getByLabel("Password", { exact: true }).fill(password);
  await click(student, "Verify your email");
  await login(student, email, password);
  await login(staff, "commons@campus.test", creds.COMMONS_PASSWORD);
  await staff.getByText("Live updates").waitFor();
  await click(student, "Add Paneer tikka bowl");
  await click(student, "Place order");
  const ticket = await student.getByText(/^Ticket #\d+$/).innerText();
  const card = staff
    .getByRole("article")
    .filter({ has: staff.getByText(ticket, { exact: true }) });
  for (const [action, status] of [
    ["Accept order", "Accepted"],
    ["Start preparation", "Preparing"],
    ["Mark ready", "Ready for pickup"],
    ["Confirm pickup", "Collected"],
  ]) {
    await click(card, action);
    await expect(student.locator(".state")).toHaveText(status, {
      timeout: 6000,
    });
  }
  await student.reload();
  await student.getByRole("button", { name: "Sign out" }).waitFor();
  await click(student, "My orders");
  await expect(student.locator(".state")).toHaveText("Collected");
  console.log(
    "PASS: Kubernetes ingress, verification mail, two Chrome sessions, live queue through pickup, persistence after reload.",
  );
} catch (err) {
  throw Error(
    err.message
      .split("Call log:")[0]
      .slice(0, 260)
      .replaceAll(password, "[redacted]")
      .replaceAll(creds.COMMONS_PASSWORD, "[redacted]"),
  );
} finally {
  await browser.close();
}
