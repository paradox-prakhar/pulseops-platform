import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const trace = randomBytes(16).toString("hex");
const graf = "http://127.0.0.1:3310/api/datasources/proxy/uid/";
const endpoint = "http://127.0.0.1:3210/api/canteens";
const response = await fetch(endpoint + "?qa=hidden-test-value", {
  headers: {
    traceparent: "00-" + trace + "-" + randomBytes(8).toString("hex") + "-01",
  },
});
assert(response.ok);
assert.equal(response.headers.get("x-trace-id"), trace);
const request = response.headers.get("x-request-id");
assert(request);
const query = encodeURIComponent(
  '{service_name="campusflow"} |= "' + trace + '"',
);
let foundLog = false,
  foundTrace = false;
for (let i = 0; i < 18; i++) {
  await wait(2500);
  for (const [name, path] of [
    ["logs", "loki/api/v1/query_range?query=" + query + "&since=10m"],
    ["traces", "api/traces/" + trace],
  ]) {
    const r = await fetch(graf + "campus-" + name + "/" + path, {
      headers: { accept: "application/json" },
    });
    const body = await r.text();
    if (i % 5 === 0) console.log(name, r.status, body.length);
    assert(!body.includes("hidden-test-value"));
    if (!r.ok || !body.includes(request)) continue;
    if (name === "logs") foundLog = body.includes(trace);
    else foundTrace = body.includes("SELECT canteens and menu");
  }
  if (foundLog && foundTrace) break;
}
assert(foundLog, "No correlated structured log");
assert(foundTrace, "No correlated HTTP and menu spans");
console.log(
  "PASS: W3C trace propagation, request ID match in Loki and Tempo, menu query span, query text excluded",
  trace,
);
