import { readFileSync } from "node:fs";
import { request } from "node:https";
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
const root = "/var/run/secrets/kubernetes.io/serviceaccount/";
const ca = readFileSync(root + "ca.crt");
const expected = Buffer.from("Bearer " + process.env.AGENT_TOKEN);
if (!/^[0-9a-f]{64}$/.test(process.env.AGENT_TOKEN || ""))
  throw Error("Agent authentication missing");
const namespace = "campusflow-dev";
const resource =
  "/apis/apps/v1/namespaces/" + namespace + "/deployments/campusflow";
const events =
  "/api/v1/namespaces/" +
  namespace +
  "/events?fieldSelector=" +
  encodeURIComponent(
    "involvedObject.kind=Deployment,involvedObject.name=campusflow",
  ) +
  "&limit=25";
async function kube(path, value) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: "kubernetes.default.svc",
        ca,
        path,
        method: value ? "PUT" : "GET",
        headers: {
          Authorization: "Bearer " + readFileSync(root + "token", "utf8"),
          "Content-Type": "application/json",
        },
      },
      (res) => {
        let data = "";
        res.on("data", (part) => {
          data += part;
          if (data.length > 1000000) req.destroy(Error("Response too large"));
        });
        res.on("end", () => {
          if (res.statusCode !== 200)
            return reject(Error("Kubernetes rejected request"));
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(Error("Kubernetes timeout")));
    req.end(value ? JSON.stringify(value) : undefined);
  });
}
createServer(async (req, res) => {
  function reply(code, data) {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  }
  const token = Buffer.from(req.headers.authorization || "");
  if (token.length !== expected.length || !timingSafeEqual(token, expected))
    return reply(401, { error: "Unauthorized" });
  if (
    req.headers["transfer-encoding"] ||
    Number(req.headers["content-length"] || 0) !== 0
  )
    return reply(400, { error: "No request payload permitted" });
  try {
    if (req.method === "GET" && req.url === "/status") {
      const d = await kube(resource);
      return reply(200, {
        namespace,
        name: d.metadata.name,
        image: d.spec.template.spec.containers[0].image,
        desired: d.spec.replicas,
        ready: d.status.readyReplicas || 0,
        updated: d.status.updatedReplicas || 0,
        observed: d.status.observedGeneration === d.metadata.generation,
      });
    }
    if (req.method === "GET" && req.url === "/events") {
      const list = await kube(events);
      return reply(
        200,
        list.items.map((e) => ({
          reason: e.reason,
          count: e.count,
          time: e.lastTimestamp,
        })),
      );
    }
    // Only touch the scale subresource when the workload has no desired replicas.
    // The chart omits replicas and HPA is inactive at zero. An operator can opt out.
    if (req.method === "POST" && req.url === "/restore-one") {
      const d = await kube(resource);
      if (
        d.metadata.annotations?.["pulseops.local/recovery"] !==
          "allow-zero-recovery" ||
        d.spec.replicas !== 0 ||
        d.spec.paused ||
        d.metadata.deletionTimestamp
      )
        return reply(409, { error: "Recovery precondition failed" });
      await kube(resource + "/scale", {
        apiVersion: "autoscaling/v1",
        kind: "Scale",
        metadata: {
          namespace,
          name: "campusflow",
          resourceVersion: d.metadata.resourceVersion,
        },
        spec: { replicas: 1 },
      });
      console.log(
        "Requested recovery of campusflow-dev/campusflow to one replica",
      );
      return reply(202, { desired: 1 });
    }
    return reply(404, { error: "Unsupported operation" });
  } catch {
    return reply(503, { error: "Kubernetes request failed" });
  }
}).listen(8080, "0.0.0.0");
