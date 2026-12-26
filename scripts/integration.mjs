import { io } from "socket.io-client";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readMessage } from "./test-mail.mjs";
import { createClient } from "redis";
import { createHmac } from "node:crypto";
import { database } from "./postgres.mjs";
import { run, app } from "./run.mjs";
import pg from "pg";
import { resolve } from "node:path";
await database(process.argv.includes("lite"));
const redis =
  process.env.PROFILE === "lite"
    ? createClient({
        socket: { host: "127.0.0.1", port: 56379, reconnectStrategy: false },
        password: process.env.REDIS_PASSWORD,
      })
    : null;
await redis?.connect();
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
const port = process.argv.includes("--browser") ? 4000 : 4100;
process.env.PULSEOPS_TEST_PORT = String(port);
const base = "http://127.0.0.1:" + port + "/api/v1/";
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
  async function mail(type) {
    return { token: await readMessage(email, type) };
  }
  const sid = () =>
    "sid:" +
    createHmac("sha256", process.env.SESSION_SECRET)
      .update(cookie.split("=")[1])
      .digest("hex");
  async function start() {
    await request("register", { email, password });
    await request("login", { email, password }, "POST", 401);
    const first = await mail("verify-email");
    await request("resend-verification", { email });
    const verify = { ...(await mail("verify-email")), password };
    assert(first.token !== verify.token);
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
    if (redis) {
      const ttl = await redis.ttl(sid());
      assert(ttl > 1750 && ttl <= 1800);
    }
  }
  async function reset() {
    await request("forgot-password", { email });
    const body = { ...(await mail("reset-password")), password: randomUUID() };
    await request("reset-password", body);
    if (redis) assert.equal(await redis.exists(sid()), 0);
    await request("reset-password", body, "POST", 400);
    await request("me", null, "GET", 401);
    await request("login", { email, password }, "POST", 401);
    password = body.password;
    await request("login", { email, password });
    await request("logout", { all: true });
    await request("me", null, "GET", 401);
  }
  return {
    email,
    start,
    request,
    mail,
    reset,
    cookie: () => cookie,
    login: () => request("login", { email, password }),
    reauth: () => request("reauth", { password }),
  };
}
try {
  run("run", "db:migrate");
  run("--filter", "@pulseops/api", "build");
  const probe = "http://127.0.0.1:" + port + "/health/ready";
  if (await fetch(probe).catch(() => null))
    throw Error("Stop the running API before testing.");
  api = app("dist/main.js", [], "apps/api");
  for (let n = 0; n < 225; n++) {
    if (api.exitCode !== null) throw Error("Test API stopped");
    if ((await fetch(probe).catch(() => null))?.ok) break;
    if (n === 224) throw Error("API readiness timeout");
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
    for (let n = 0; n < 100; n++) {
      if (web.exitCode !== null) throw Error("Test frontend stopped");
      if (
        (await fetch("http://127.0.0.1:3000/health/ready").catch(() => null))
          ?.ok
      )
        break;
      if (n === 99) throw Error("Frontend readiness timeout");
      await new Promise((r) => setTimeout(r, 300));
    }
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
    await b.request(projects + "/" + p.id + "/deployments", null, "GET", 403);
    const other = await b.request("orgs", { name: "Other" });
    await b.request(
      "orgs/" + other.id + "/projects/" + p.id,
      data,
      "PATCH",
      404,
    );
    await a.request(path + "/invite", { email: b.email, role: "VIEWER" });
    const invite = await b.mail("invite");
    await a.request("orgs/accept", invite, "POST", 400);
    const before = b.cookie();
    await b.request("orgs/accept", invite);
    assert(before !== b.cookie());
    await b.request("orgs/accept", invite, "POST", 400);
    assert.equal((await b.request(projects)).length, 1);
    await b.request(projects, { ...data, environment: "Staging" }, "POST", 403);
    await b.request(path + "/audit", null, "GET", 403);
    const deploymentWrites = process.argv.includes("--deploy")
      ? await (
          await import("./test-deploy.mjs")
        ).testDeploy(
          a,
          b,
          projects + "/" + p.id,
          (await a.request(projects))[0].environments[0].id,
        )
      : 0;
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
    assert.equal(
      (await a.request(path + "/audit")).length,
      7 + deploymentWrites,
    );
    for (const role of ["ADMIN", "DEVELOPER"]) {
      const c = account();
      await c.start();
      await a.request(path + "/invite", { email: c.email, role });
      await c.request("orgs/accept", await c.mail("invite"));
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
    const oldCookie = a.cookie();
    const fixture2 = new pg.Client({
      connectionString: process.env.DATABASE_URL,
    });
    await fixture2.connect();
    try {
      await fixture2.query(
        'UPDATE "Session" SET "createdAt"=now()-interval \'20 minutes\' WHERE "userId" IN (SELECT id FROM "User" WHERE email=$1)',
        [a.email],
      );
    } finally {
      await fixture2.end();
    }
    await a.request(
      path +
        "/team/" +
        (await a.request(path + "/team")).find((m) => m.email === a.email).id,
      { role: "REMOVE" },
      "PATCH",
      403,
    );
    await a.reauth();
    assert(a.cookie() !== oldCookie);
    assert.equal(
      (await fetch(base + "me", { headers: { cookie: oldCookie } })).status,
      401,
    );
    const members = await a.request(path + "/team");
    const owner = members.find((m) => m.email === a.email);
    const viewer = members.find((m) => m.email === b.email);
    await a.request(
      path + "/team/" + owner.id,
      { role: "DEVELOPER" },
      "PATCH",
      409,
    );
    await a.request(
      path + "/team/" + owner.id,
      { role: "REMOVE" },
      "PATCH",
      409,
    );
    await b.login();
    await b.request(
      path + "/team/" + viewer.id,
      { role: "ADMIN" },
      "PATCH",
      403,
    );
    const pending = account();
    await a.request(path + "/invite", { email: pending.email, role: "VIEWER" });
    assert(
      (await a.request(path + "/invitations")).some(
        (i) => i.email === pending.email,
      ),
    );
    await a.request(path + "/invitations", { email: pending.email }, "DELETE");
    assert.equal((await a.request(path + "/invitations")).length, 0);
    const socketFor = (actor, orgId) =>
      io("http://127.0.0.1:" + port, {
        autoConnect: false,
        reconnection: false,
        transports: ["websocket"],
        extraHeaders: {
          Origin: process.env.WEB_ORIGIN,
          Cookie: actor.cookie(),
        },
        auth: { orgId },
      });
    const denied = socketFor(a, other.id),
      live = socketFor(b, org.id);
    const event = (socket, name) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("Timed out waiting for " + name)),
          5000,
        );
        socket.once(name, () => {
          clearTimeout(timeout);
          resolve();
        });
      });
    try {
      const blocked = event(denied, "connect_error");
      denied.connect();
      await blocked;
      for (let i = 0; i < 2; i++) {
        const open = event(live, "connect");
        live.connect();
        await open;
        const change = event(live, "workspace.changed");
        const proj = await a.request(projects, {
          ...data,
          name: "Realtime " + i,
          environment: "Development",
        });
        await change;
        if (!i) {
          live.disconnect();
          const env = (await a.request(projects)).find((p) => p.id === proj.id)
            .environments[0];
          await a.request(
            projects + "/" + proj.id + "/environments/" + env.id,
            { name: "Production" },
            "PATCH",
          );
          await b.request(
            projects + "/" + proj.id + "/environments/" + env.id,
            { name: "Staging" },
            "PATCH",
            403,
          );
        } else
          assert(
            (await b.request(projects)).some(
              (p) =>
                p.name === "Realtime 0" &&
                p.environments[0].name === "Production",
            ),
          );
      }
      const disconnect = event(live, "disconnect");
      await a.request(
        path + "/team/" + viewer.id,
        { role: "DEVELOPER" },
        "PATCH",
      );
      await disconnect;
    } finally {
      live.disconnect();
      denied.disconnect();
    }
    await b.request("me", null, "GET", 401);
    await b.login();
    await b.request(projects, {
      ...data,
      name: "After promotion",
      environment: "Development",
    });
    await a.request(path + "/team/" + viewer.id, { role: "REMOVE" }, "PATCH");
    await b.request("me", null, "GET", 401);
    await b.login();
    await b.request(projects, null, "GET", 403);
    console.log(
      "PASS: reauthentication, invitation revocation, last-owner safety, session invalidation, live isolation and reconnect.",
    );

    await a.reset();

    console.log(
      "PASS: authentication, CSRF, single use, revocation, tenant isolation, invitation, viewer denial, CRUD and audit.",
    );
  }
} finally {
  redis?.destroy();
  web?.kill();
  api?.kill();
  if (api && api.exitCode === null)
    await new Promise((r) => api.once("exit", r));
  await admin.query("DROP DATABASE " + name);
  await admin.end();
}
