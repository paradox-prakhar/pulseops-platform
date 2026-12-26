import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";
export const base = "http://127.0.0.1:3201";
export async function link(email) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const { messages } = await (
      await fetch("http://127.0.0.1:8026/api/v1/messages?limit=100")
    ).json();
    const target = messages.find((m) => m.To.some((t) => t.Address === email));
    if (target) {
      const message = await (
        await fetch("http://127.0.0.1:8026/api/v1/message/" + target.ID)
      ).json();
      const url = message.Text.trim().split("\n").at(-1);
      if (!url.startsWith(base + "/#verify="))
        throw Error("Unexpected verification destination");
      return url;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("No campus email received");
}
export function client() {
  let cookie = "";
  const request = async (
    path,
    body,
    method = body ? "POST" : "GET",
    status = method === "POST" ? 201 : 200,
  ) => {
    const res = await fetch(base + "/api/" + path, {
      method,
      body: body && JSON.stringify(body),
      headers: {
        cookie,
        origin: base,
        "x-campus": "1",
        "Content-Type": "application/json",
      },
    });
    const json = await res.json();
    assert.equal(
      res.status,
      status,
      method +
        " " +
        path +
        " returned " +
        res.status +
        " " +
        (json.message || ""),
    );
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    return json;
  };
  return { request, cookie: () => cookie };
}
async function student() {
  const u = client();
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  await u.request("register", { email, password });
  await u.request("login", { email, password }, "POST", 401);
  const code = (await link(email)).split("#verify=")[1];
  await u.request("verify", { code, password });
  await u.request("verify", { code, password }, "POST", 400);
  await u.request("login", { email, password });
  return u;
}
export async function checkCampus() {
  assert.equal(
    (await fetch(base + "/api/register", { method: "POST" })).status,
    403,
  );
  const a = await student(),
    b = await student(),
    staff = client(),
    other = client();
  await staff.request("login", {
    email: "commons@campus.test",
    password: process.env.COMMONS_PASSWORD,
  });
  await other.request("login", {
    email: "library@campus.test",
    password: process.env.LIBRARY_PASSWORD,
  });
  const list = await a.request("canteens");
  const canteen = list.find((c) => c.name === "The Commons");
  const item = canteen.items[0];
  const cart = {
    requestId: randomUUID(),
    canteenId: canteen.id,
    items: [{ id: item.id, quantity: 2, expectedPrice: item.price }],
  };
  await a.request("orders", { ...cart, total: 1 }, "POST", 400);
  await a.request("stats", null, "GET", 403);
  await a.request("menu/" + item.id, { price: 1 }, "PATCH", 403);
  await other.request("menu/" + item.id, { available: false }, "PATCH", 404);
  const many = await Promise.all(
    Array.from({ length: 6 }, () => a.request("orders", cart)),
  );
  assert.equal(new Set(many.map((o) => o.id)).size, 1);
  const order = many[0],
    path = "orders/" + order.id;
  assert.equal(order.total, item.price * 2);
  await a.request(
    "orders",
    { ...cart, items: [{ ...cart.items[0], quantity: 1 }] },
    "POST",
    409,
  );
  const concurrent = await Promise.all(
    [a, b, a, b, b, a].map((u) =>
      u.request("orders", { ...cart, requestId: randomUUID() }),
    ),
  );
  assert.equal(new Set([order, ...concurrent].map((o) => o.ticket)).size, 7);
  await b.request(path, { status: "CANCELLED" }, "PATCH", 404);
  await a.request(path, { status: "ACCEPTED" }, "PATCH", 403);
  await other.request(path, { status: "ACCEPTED" }, "PATCH", 404);
  await staff.request(path, { status: "COMPLETED" }, "PATCH", 409);
  await staff.request("menu/" + item.id, { available: false }, "PATCH");
  await a.request("orders", { ...cart, requestId: randomUUID() }, "POST", 409);
  await staff.request(
    "menu/" + item.id,
    { available: true, price: item.price + 500 },
    "PATCH",
  );
  await a.request("orders", { ...cart, requestId: randomUUID() }, "POST", 409);
  assert.equal((await a.request("orders", cart)).items[0].price, item.price);
  const replica = "http://127.0.0.1:3202";
  const peer = io(replica, {
    transports: ["websocket"],
    extraHeaders: { Origin: replica, Cookie: a.cookie() },
    reconnection: false,
  });
  try {
    const once = (event) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("No " + event)), 5000);
        peer.once(event, () => {
          clearTimeout(timer);
          resolve();
        });
      });
    await once("connect");
    const menuChanged = once("menu.changed");
    await staff.request("menu/" + item.id, { available: true }, "PATCH");
    await menuChanged;
    const changed = once("order.status_changed");
    await staff.request(path, { status: "ACCEPTED" }, "PATCH");
    await changed;
    await a.request(path, { status: "CANCELLED" }, "PATCH", 403);
    for (const status of ["PREPARING", "READY", "COMPLETED"])
      await staff.request(path, { status }, "PATCH");
  } finally {
    peer.disconnect();
  }
  await staff.request(path, { status: "READY" }, "PATCH", 409);
  await a.request(
    "orders/" + concurrent[0].id,
    { status: "CANCELLED" },
    "PATCH",
  );
  const history = (await a.request("orders")).find((o) => o.id === order.id);
  assert.deepEqual(
    history.history.map((e) => e.status),
    ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED"],
  );
  const stats = await staff.request("stats");
  assert.equal(stats.completed, 1);
  assert.equal(stats.failures, 3);
  assert.equal(stats.queue, 5);
  assert(stats.wait !== null && stats.prep !== null);
  const metrics = await (await fetch("http://127.0.0.1:9466/metrics")).text();
  assert(
    metrics.includes("campus_http_requests_total") &&
      metrics.includes("campus_http_duration_bucket") &&
      metrics.includes("campus_active_queue") &&
      metrics.includes("campus_completed_orders"),
  );
  console.log(
    "PASS: Mailpit, cross-counter access, 6 duplicate submissions, 7 distinct tickets, price snapshots, stale cart, cancellation, status history, cross-process Socket.IO menu and status updates, daily stats and OpenTelemetry",
  );
}
