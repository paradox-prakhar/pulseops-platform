import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3310";
const grafana = await fetch(base + "/api/dashboards/uid/campusflow");
assert(grafana.ok);
const { dashboard, meta } = await grafana.json();
assert(!meta.canEdit && dashboard.panels.length === 12);
for (const expr of [
  'up{job="campusflow"}',
  "sum(max by (canteen) (campus_active_queue))",
  "sum(campus_completed_orders_total)",
  "sum(campus_http_requests_total)",
  "sum(campus_http_duration_count)",
]) {
  const r = await fetch(
    base +
      "/api/datasources/proxy/uid/campus/api/v1/query?query=" +
      encodeURIComponent(expr),
  );
  assert(r.ok, "Query failed " + r.status);
  const series = (await r.json()).data.result;
  assert(series.length > 0, "No samples for " + expr);
  console.log(expr, series[0].value[1]);
  if (expr.startsWith("up")) assert.equal(series[0].value[1], "1");
}
const chrome = await chromium.launch({ channel: "chrome" });
try {
  const page = await chrome.newPage({ viewport: { width: 1366, height: 850 } });
  await page.goto(base + "/d/campusflow/campusflow-order-operations?kiosk");
  await page
    .getByText("Active tickets", { exact: true })
    .first()
    .waitFor({ timeout: 18000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: ".local/campus-monitoring.png" });
  console.log("PASS: Grafana viewer, twelve panels and Prometheus samples");
} finally {
  await chrome.close();
}
