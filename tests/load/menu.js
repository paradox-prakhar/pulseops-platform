import http from "k6/http";
import { check, sleep } from "k6";
export const options = {
  vus: 2,
  duration: "15s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
    checks: ["rate==1"],
  },
};
export default function () {
  const response = http.get(
    "http://pulseops-local-control-plane:30210/api/canteens",
    { timeout: "3s", redirects: 0 },
  );
  check(response, {
    "menu available": (r) =>
      r.status === 200 && Array.isArray(r.json()) && r.json().length > 0,
  });
  sleep(0.15);
}
