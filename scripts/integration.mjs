import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { database } from "./postgres.mjs";
import { run, app } from "./run.mjs";
import pg from "pg";
import { resolve } from "node:path";
await database(process.argv.includes("lite"));
if (process.env.PROFILE !== "windows")
  throw Error("Local integration fixture uses the Windows mail directory.");
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
const name = "pulseops_test_" + randomBytes(6).toString("hex");
await admin.query("CREATE DATABASE " + name);
process.env.DATABASE_URL = process.env.DATABASE_URL.replace(
  /pulseops_control$/,
  name,
);
process.env.MAIL_DIR = resolve(".local", name);
let api, web;
const base = "http://127.0.0.1:4000/api/v1/";
const headers = {
  origin: process.env.WEB_ORIGIN,
  "x-pulseops": "1",
  "content-type": "application/json",
};
function account() {
  const email = randomUUID() + "@example.test";
  let password = randomUUID(),
    cookie = "";
  async function request(
    path,
    data,
    method = data ? "POST" : "GET",
    status = method === "POST" ? 201 : 200,
  ) {
    const r = await fetch(base + path, {
      method,
      headers: { ...headers, cookie },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await r.json();
    assert.equal(
      r.status,
      status,
      method + " " + path + " " + (result.message || ""),
    );
    if (r.headers.get("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return result;
  }
  function mail(type) {
    for (const f of readdirSync(process.env.MAIL_DIR).reverse()) {
      const content = readFileSync(resolve(process.env.MAIL_DIR, f), "utf8");
      if (content.includes(email) && content.includes("/" + type + "#"))
        return { token: content.split("#")[1].trim() };
    }
    throw Error("Missing local mail: " + type);
  }
  async function start() {
    await request("register", { email, password });
    await request("login", { email, password }, "POST", 401);
    const verify = { ...mail("verify-email"), password };
    await request(
      "verify-email",
      { ...verify, password: randomUUID() },
      "POST",
      400,
    );
    await request("verify-email", verify);
    await request("verify-email", verify, "POST", 400);
    await request("login", { email, password });
    assert.equal((await request("me")).email, email);
  }
  async function reset() {
    await request("forgot-password", { email });
    const body = { ...mail("reset-password"), password: randomUUID() };
    await request("reset-password", body);
    await request("reset-password", body, "POST", 400);
    await request("me", null, "GET", 401);
    await request("login", { email, password }, "POST", 401);
    password = body.password;
    await request("login", { email, password });
    await request("logout", { all: true });
    await request("me", null, "GET", 401);
  }
  return { email, start, request, mail, reset };
}
try {
  run("run", "db:migrate");
  run("--filter", "@pulseops/api", "build");
  const probe = "http://127.0.0.1:4000/health/ready";
  if (await fetch(probe).catch(() => null))
    throw Error("Stop the running API before testing.");
  api = app("dist/main.js", [], "apps/api");
  for (let n = 0; n < 50; n++) {
    if (api.exitCode !== null) throw Error("Test API stopped");
    if ((await fetch(probe).catch(() => null))?.ok) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(
    (await fetch(base + "register", { method: "POST" })).status,
    403,
  );
  if (process.argv.includes("--browser")) {
    web = app(
      "node_modules/next/dist/bin/next",
      ["start", "-H", "127.0.0.1"],
      "apps/web",
    );
    await new Promise((r) => setTimeout(r, 1600));
    if (web.exitCode !== null)
      throw Error("Web server could not start. Check port 3000.");
    const browser = app("node_modules/@playwright/test/cli.js", ["test"], ".");
    const exit = await new Promise((r) => browser.on("exit", r));
    if (exit !== 0) throw Error("Browser checks failed.");
  } else {
    const a = account(),
      b = account();
    await a.start();
    await b.start();
    const org = await a.request("orgs", { name: "Lab" });
    const path = "orgs/" + org.id;
    const projects = path + "/projects";
    const data = { name: "CampusFlow", description: "Queue" };
    const p = await a.request(projects, {
      ...data,
      environment: "Development",
    });
    assert.equal(
      (await a.request(projects))[0].environments[0].name,
      "Development",
    );
    await b.request(projects, null, "GET", 403);
    const other = await b.request("orgs", { name: "Other" });
    await b.request(
      "orgs/" + other.id + "/projects/" + p.id,
      data,
      "PATCH",
      404,
    );
    await a.request(path + "/invite", { email: b.email, role: "VIEWER" });
    const invite = b.mail("invite");
    await a.request("orgs/accept", invite, "POST", 400);
    await b.request("orgs/accept", invite);
    await b.request("orgs/accept", invite, "POST", 400);
    assert.equal((await b.request(projects)).length, 1);
    await b.request(projects, { ...data, environment: "Staging" }, "POST", 403);
    await b.request(path + "/audit", null, "GET", 403);
    await a.request(projects + "/" + p.id + "/environments", {
      name: "Staging",
    });
    await a.request(
      projects + "/" + p.id + "/environments",
      { name: "Staging" },
      "POST",
      409,
    );
    await b.request(
      projects + "/" + p.id + "/environments",
      { name: "Production" },
      "POST",
      403,
    );
    assert.equal((await a.request(projects))[0].environments.length, 2);
    await a.request(
      projects + "/" + p.id,
      { ...data, name: "New name" },
      "PATCH",
    );
    await a.request(projects + "/" + p.id, {}, "DELETE");
    assert.equal((await a.request(projects)).length, 0);
    assert.equal((await a.request(path + "/audit")).length, 7);
    for (const role of ["ADMIN", "DEVELOPER"]) {
      const c = account();
      await c.start();
      await a.request(path + "/invite", { email: c.email, role });
      await c.request("orgs/accept", c.mail("invite"));
      const project = await c.request(projects, {
        ...data,
        name: role,
        environment: "Staging",
      });
      await c.request(
        path + "/audit",
        null,
        "GET",
        role === "ADMIN" ? 200 : 403,
      );
      await c.request(
        projects + "/" + project.id,
        {},
        "DELETE",
        role === "ADMIN" ? 200 : 403,
      );
      await c.request("logout", {});
    }
    const fixture = new pg.Client({
      connectionString: process.env.DATABASE_URL,
    });
    await fixture.connect();
    try {
      const aged = await fixture.query(
        'UPDATE "Session" SET "lastSeen"=now()-interval \'31 minutes\' WHERE "userId" IN (SELECT id FROM "User" WHERE email=$1) RETURNING "lastSeen",now(), "expiresAt"',
        [b.email],
      );
      assert.equal(aged.rowCount, 1);
      const remaining = aged.rows[0].expiresAt - aged.rows[0].now;
      assert(
        remaining > 43100000 && remaining <= 43200000,
        "Session should expire 12 hours after login",
      );
      await b.request("me", null, "GET", 401);
    } finally {
      await fixture.end();
    }
    await a.reset();

    console.log(
      "PASS: authentication, CSRF, single use, revocation, tenant isolation, invitation, viewer denial, CRUD and audit.",
    );
  }
} finally {
  web?.kill();
  api?.kill();
  if (api && api.exitCode === null)
    await new Promise((r) => api.once("exit", r));
  await admin.query("DROP DATABASE " + name);
  await admin.end();
}
