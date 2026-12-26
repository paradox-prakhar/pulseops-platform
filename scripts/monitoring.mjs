import { guard, apply, kubectl } from "./local-cluster.mjs";
import { ensureImage } from "./cluster-images.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
guard();
for (const image of ["prom/prometheus:v3.5.0", "grafana/grafana:12.4.5"])
  await ensureImage(image);
const list = await fetch("http://127.0.0.1:3210/api/canteens", {
  redirect: "error",
  signal: AbortSignal.timeout(6000),
});
if (!list.ok)
  throw Error("Wait for the CampusFlow ingress before configuring telemetry");
const shops = await list.json();
const cards = [
  ["Active tickets", "sum(max by (canteen) (campus_active_queue))", "short"],
  ["Orders received · current pods", "sum(campus_orders_total)", "short"],
  ["Picked up · current pods", "sum(campus_completed_orders_total)", "short"],
  [
    "Mean wait · current pods",
    "sum(campus_wait_sum) / (sum(campus_wait_count) > 0)",
    "s",
  ],
  [
    "Orders per minute · 5 min average",
    "sum(rate(campus_orders_total[5m])) * 60",
    "short",
  ],
  ["Queue by canteen", "max by (canteen) (campus_active_queue)", "short"],
  ["Mean wait · 5 min", "campus:wait_seconds:mean5m", "s"],
  ["Metrics endpoint availability", 'up{job="campusflow"}', "short"],
  [
    "API requests per second",
    "sum(rate(campus_http_requests_total[5m]))",
    "reqps",
  ],
  [
    "API latency · p95",
    "histogram_quantile(0.95,sum by (le) (rate(campus_http_duration_bucket[5m])))",
    "s",
  ],
  [
    "HTTP responses by status",
    "sum by (status) (rate(campus_http_requests_total[5m]))",
    "reqps",
  ],
  [
    "API latency · p99",
    "histogram_quantile(0.99,sum by (le) (rate(campus_http_duration_bucket[5m])))",
    "s",
  ],
];
const datasource = { type: "prometheus", uid: "campus" };
const dashboard = {
  title: "CampusFlow · Order operations",
  uid: "campusflow",
  schemaVersion: 39,
  version: 3,
  refresh: "10s",
  editable: false,
  time: { from: "now-15m", to: "now" },
  panels: cards.map(([title, expr, unit], i) => ({
    id: i + 1,
    title,
    type: i < 4 ? "stat" : "timeseries",
    datasource,
    gridPos:
      i < 4
        ? { w: 6, h: 5, x: 6 * i, y: 0 }
        : { w: 12, h: 8, x: 12 * (i % 2), y: 5 + 8 * Math.floor((i - 4) / 2) },
    targets: [
      {
        refId: "A",
        expr,
        datasource,
        instant: i < 4,
        range: i >= 4,
        legendFormat:
          i === 5 ? "{{canteen}}" : i === 10 ? "HTTP {{status}}" : title,
      },
    ],
    fieldConfig: {
      defaults: { unit, min: 0, color: { mode: "palette-classic" } },
      overrides:
        i === 5
          ? shops.map((shop) => ({
              matcher: { id: "byName", options: shop.id },
              properties: [{ id: "displayName", value: shop.name }],
            }))
          : [],
    },
    options:
      i < 4
        ? {
            reduceOptions: { calcs: ["lastNotNull"], values: false },
            graphMode: "none",
            colorMode: "value",
          }
        : {
            legend: {
              displayMode: "list",
              placement: "bottom",
              showLegend: i === 5 || i === 10,
            },
          },
  })),
};
apply({
  apiVersion: "v1",
  kind: "ConfigMap",
  metadata: { name: "grafana-dashboards", namespace: "monitoring" },
  data: { "campus.json": JSON.stringify(dashboard) },
});
const services = readFileSync(
  "infra/monitoring/services.yaml",
  "utf8",
).replaceAll("\r\n", "\n");
const digest = createHash("sha256").update(services).digest("hex");
console.log(
  kubectl(
    ["apply", "-f", "-"],
    services.replaceAll(
      "  template:\n    metadata:\n",
      '  template:\n    metadata:\n      annotations: {pulseops.local/config: "' +
        digest +
        '"}\n',
    ),
  ),
);
for (const name of ["prometheus", "grafana"])
  console.log(
    kubectl([
      "rollout",
      "status",
      "deployment/" + name,
      "-n",
      "monitoring",
      "--timeout=150s",
    ]),
  );
