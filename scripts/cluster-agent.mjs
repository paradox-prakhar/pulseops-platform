import { spawn } from "node:child_process";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { guard, config, context, kubectl, apply } from "./local-cluster.mjs";
import assert from "node:assert/strict";
const namespace = "pulseops-system",
  file = ".local/agent-token";
export function installAgent() {
  guard();
  if (!existsSync(file)) {
    if (
      kubectl([
        "get",
        "secret",
        "agent-auth",
        "-n",
        namespace,
        "--ignore-not-found",
      ])
    )
      throw Error("Agent credential missing");
    writeFileSync(file, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  }
  apply({
    apiVersion: "v1",
    kind: "Secret",
    metadata: { namespace, name: "agent-auth" },
    immutable: true,
    data: { token: readFileSync(file).toString("base64") },
  });
  const code = readFileSync("services/cluster-agent/agent.mjs", "utf8");
  apply({
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: { namespace, name: "agent-code" },
    data: { "agent.mjs": code },
  });
  const yaml = readFileSync("infra/kind/agent.yaml", "utf8").replace(
    "      labels: {app: pulseops-agent}",
    "      annotations: {pulseops.local/code: '" +
      createHash("sha256").update(code).digest("hex") +
      "'}\n      labels: {app: pulseops-agent}",
  );
  console.log(kubectl(["apply", "-f", "-"], yaml));
  console.log(
    kubectl([
      "rollout",
      "status",
      "deployment/pulseops-agent",
      "-n",
      namespace,
      "--timeout=90s",
    ]),
  );
}
export async function withAgent(fn) {
  guard();
  const child = spawn(
    "kubectl",
    [
      "--context",
      context,
      "--kubeconfig",
      config,
      "port-forward",
      "--address",
      "127.0.0.1",
      "-n",
      namespace,
      "deployment/pulseops-agent",
      ":8080",
    ],
    { windowsHide: true },
  );
  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Agent connection timed out")),
        15000,
      );
      child.once("error", reject);
      child.once("exit", () => {
        clearTimeout(timer);
        reject(Error("Agent unavailable"));
      });
      child.stdout.on("data", (part) => {
        const match = part.toString().match(/127\.0\.0\.1:(\d+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
    });
    const token = readFileSync(file, "utf8");
    return await fn(async (path, status = 200, auth = true, body) => {
      const res = await fetch("http://127.0.0.1:" + port + "/" + path, {
        headers: { authorization: "Bearer " + (auth ? token : "invalid") },
        signal: AbortSignal.timeout(10000),
        method: path === "restore-one" || body ? "POST" : "GET",
        body,
      });
      assert.equal(res.status, status, path + " returned " + res.status);
      return res.json();
    });
  } finally {
    child.kill();
  }
}
if (process.argv[2] === "--install-agent") installAgent();
if (process.argv[2] === "--agent-status")
  await withAgent(async (request) =>
    console.log(await request("status"), await request("events")),
  );
