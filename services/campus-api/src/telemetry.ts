import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { env, requests, latency, exportErrors } from "./runtime.js";

const context = new AsyncLocalStorage<{
  traceId: string;
  spanId: string;
  children: object[];
}>();
const endpoint = "http://alloy.monitoring.svc.cluster.local:4318/v1/";
const nanos = (ms: number) => BigInt(Math.round(ms * 1000)) * 1000n + "";
const attr = (key: string, stringValue: string) => ({
  key,
  value: { stringValue },
});
const resource = {
  attributes: [
    attr("service.name", "campusflow"),
    attr("deployment.environment.name", "development"),
    attr("service.instance.id", process.env.HOSTNAME || "local"),
  ],
};
const scope = { name: "campusflow.http" };
let pending = 0;
// Bound the exporter independently from checkout. Only allow-listed fields leave the API.
async function emit(signal: "logs" | "traces", body: object) {
  if (env.CAMPUS_PORT !== 3210 || env.CAMPUS_BIND !== "0.0.0.0") return;
  if (pending >= 32) {
    exportErrors.add(1);
    return;
  }
  pending++;
  try {
    const r = await fetch(endpoint + signal, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(1800),
    });
    await r.body?.cancel();
    if (!r.ok) exportErrors.add(1);
  } catch {
    exportErrors.add(1);
  } finally {
    pending--;
  }
}
export async function menuRead<T>(read: () => Promise<T>) {
  const parent = context.getStore();
  const start = performance.now();
  try {
    return await read();
  } finally {
    if (parent)
      parent.children.push({
        traceId: parent.traceId,
        parentSpanId: parent.spanId,
        spanId: randomBytes(8).toString("hex"),
        name: "SELECT canteens and menu",
        kind: 3,
        startTimeUnixNano: nanos(performance.timeOrigin + start),
        endTimeUnixNano: nanos(performance.timeOrigin + performance.now()),
        attributes: [attr("db.system.name", "postgresql")],
      });
  }
}
export function observe(req: Request, res: Response, next: NextFunction) {
  const parent = /^00-([0-9a-f]{32})-([0-9a-f]{16})-0[01]$/.exec(
    req.get("traceparent") || "",
  );
  const valid = parent && !/^0+$/.test(parent[1]) && !/^0+$/.test(parent[2]);
  const traceId = valid ? parent[1] : randomBytes(16).toString("hex");
  const spanId = randomBytes(8).toString("hex"),
    start = performance.now();
  const children: object[] = [];
  const requestId = String(res.getHeader("X-Request-ID"));
  res.set("X-Trace-ID", traceId);
  res.once("finish", () => {
    const end = performance.now(),
      duration = end - start;
    const method = ["GET", "POST", "PATCH", "DELETE"].includes(req.method)
      ? req.method
      : "OTHER";
    const status = res.statusCode;
    requests.add(1, { method, status });
    latency.record(duration / 1000, { method, status });
    const route =
      typeof req.route?.path === "string" ? req.route.path : "unmatched";
    const message = method + " " + route;
    const severityText =
      status >= 500 ? "ERROR" : status >= 400 ? "WARN" : "INFO";
    const log = JSON.stringify({
      timestamp: new Date().toISOString(),
      service: "campusflow",
      environment: "development",
      requestId,
      traceId,
      deployment: process.env.HOSTNAME || "local",
      severity: severityText,
      message,
      status,
      durationMs: Math.round(duration),
    });
    if (method !== "GET" || status >= 400) console.log(log);
    const endTimeUnixNano = nanos(performance.timeOrigin + end);
    const server = {
      traceId,
      spanId,
      parentSpanId: valid ? parent[2] : undefined,
      kind: 2,
      name: message,
      startTimeUnixNano: nanos(performance.timeOrigin + start),
      endTimeUnixNano,
      status: { code: status >= 500 ? 2 : 1 },
      attributes: [
        attr("request.id", requestId),
        attr("http.request.method", method),
        {
          key: "http.response.status_code",
          value: { intValue: String(status) },
        },
      ],
    };
    void emit("traces", {
      resourceSpans: [
        { resource, scopeSpans: [{ scope, spans: [server, ...children] }] },
      ],
    });
    void emit("logs", {
      resourceLogs: [
        {
          resource,
          scopeLogs: [
            {
              scope,
              logRecords: [
                {
                  timeUnixNano: endTimeUnixNano,
                  traceId,
                  spanId,
                  severityText,
                  body: { stringValue: log },
                },
              ],
            },
          ],
        },
      ],
    });
  });
  context.run({ traceId, spanId, children }, next);
}
