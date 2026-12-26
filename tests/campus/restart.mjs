import "../../scripts/run.mjs";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
process.loadEnvFile(".local/campus.env");
const compose = (...args) =>
  execFileSync(
    "docker",
    [
      "compose",
      "--env-file",
      ".local/campus.env",
      "-f",
      "compose.campus.yaml",
      "--profile",
      "standard",
      ...args,
    ],
    { encoding: "utf8" },
  );
const base = "http://127.0.0.1:3200";
const api = async (path, cookie = "") => {
  const res = await fetch(base + "/api/" + path, { headers: { cookie } });
  assert(res.ok);
  return res.json();
};
assert.match(await (await fetch(base)).text(), /CampusFlow/);
const login = await fetch(base + "/api/login", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    origin: base,
    "x-campus": "1",
  },
  body: JSON.stringify({
    email: "commons@campus.test",
    password: process.env.COMMONS_PASSWORD,
  }),
});
assert.equal(login.status, 201);
const cookie = login.headers.get("set-cookie").split(";")[0];
const before = await api("me", cookie),
  menu = await api("canteens");
assert(before.staffOf && menu.length === 2);
assert.equal(compose("exec", "-T", "campus", "id", "-u").trim(), "1000");
compose("restart", "campus-db", "campus");
for (let n = 0; n < 80; n++) {
  if ((await fetch(base + "/health/ready").catch(() => null))?.ok) break;
  await delay(500);
}
assert.deepEqual(await api("me", cookie), before);
assert.deepEqual(await api("canteens"), menu);
assert(
  (
    await fetch(base + "/api/logout", {
      method: "POST",
      headers: {
        cookie,
        origin: base,
        "x-campus": "1",
        "Content-Type": "application/json",
      },
      body: "{}",
    })
  ).ok,
);
console.log(
  "PASS: non-root application, static UI, preserved menu IDs and staff session after app and PostgreSQL restart",
);
