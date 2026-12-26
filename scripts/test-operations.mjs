import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { assess } from "./risk.mjs";
const good = Array.from({ length: 5 }, () => ({ ok: true, ms: 15 }));
const baseline = { control: good, candidate: good, restarts: 0, ready: true };
for (const [change, expected] of [
  [{}, "PASS"],
  [{ control: [] }, "BLOCK"],
  [{ candidate: good.slice(0, 4) }, "BLOCK"],
  [{ control: [...good, { ok: false, ms: 19 }] }, "BLOCK"],
  [{ ready: undefined }, "BLOCK"],
  [{ restarts: -1 }, "BLOCK"],
  [{ candidate: [...good, { ok: false, ms: 200 }] }, "ABORT"],
  [{ ready: false }, "ABORT"],
  [{ restarts: 1 }, "ABORT"],
  [{ candidate: [...good, { ok: true, ms: 601 }] }, "ABORT"],
])
  assert.equal(assess({ ...baseline, ...change }).verdict, expected);
const url = "http://127.0.0.1:3400";
const request = (path, opts = {}) =>
  fetch(url + path, {
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    ...opts,
  });
const forbidden = await request("/alerts", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
assert.equal(forbidden.status, 401);
const list = await (await request("/incidents")).json();
const record = list.find(
  (r) => r.title === "Development canary rejected" && r.state === "CLOSED",
);
assert(record, "Run pnpm drill:fault first");
assert.deepEqual(
  record.events.map((e) => e.state),
  [
    "DETECTED",
    "ACKNOWLEDGED",
    "INVESTIGATING",
    "MITIGATING",
    "RESOLVED",
    "CLOSED",
  ],
);
assert.deepEqual(
  record.analysis.supporting_evidence,
  record.events.map((e) => "E" + e.seq),
);
const history = await (await request("/history")).json();
assert(
  history.some(
    (r) => r.run === record.key && r.verdict === "ABORT" && r.errors === 5,
  ),
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url);
    await expect(page.locator("#updated")).toContainText("Measured", {
      timeout: 12000,
    });
    await expect(page.locator("#metrics")).toContainText("Online");
    const detail = page.locator("#event-" + record.key);
    if (!(await detail.evaluate((e) => e.open)))
      await detail.locator("summary").click();
    await expect(detail.locator(".event")).toHaveCount(6);
    await expect(detail.locator(".analysis")).toContainText("confidence");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const done = page.waitForResponse((r) => r.url() === url + "/overview");
    await page.getByRole("button", { name: "Refresh now" }).click();
    assert((await done).ok());
    await page.screenshot({
      path: ".local/ops" + width + ".png",
      fullPage: true,
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS release gates, receiver denial, six-step evidence, metrics and browser refresh at 360 and 1440 px",
  );
} finally {
  await browser.close();
}
