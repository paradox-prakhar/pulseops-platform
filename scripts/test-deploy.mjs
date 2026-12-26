import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { setTimeout as delay } from "node:timers/promises";
import {
  brokerOptions,
  connect,
  topology,
  claim,
  consume,
  expire,
  dispatch,
} from "../services/deploy-worker/worker.mjs";

export async function testDeploy(a, b, projectPath, environment) {
  const url = projectPath + "/deployments";
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const queue = "test." + randomUUID();
  const open = () => connect(brokerOptions("127.0.0.1", 55672));
  let bus = await open();
  const req = { environment, request: randomUUID() };
  let writes = 0;
  try {
    await topology(bus.channel, queue);
    await b.request(url, req, "POST", 403);
    const submissions = await Promise.all(
      Array.from({ length: 5 }, () => a.request(url, req)),
    );
    assert.equal(new Set(submissions.map((job) => job.id)).size, 1);
    const job = submissions[0];
    writes++;
    assert.equal((await a.request(url)).length, 1);
    await b.request(url + "/" + job.id + "/cancel", {}, "POST", 403);
    await a.request(projectPath, {}, "DELETE", 409);
    const cancel = async (id) => {
      writes++;
      return a.request(url + "/" + id + "/cancel", {});
    };
    await cancel(job.id);
    const push = () => a.request(url, { environment, request: randomUUID() });
    const race = await Promise.allSettled([push(), push(), push()]);
    const winners = race.filter((r) => r.status === "fulfilled");
    assert.equal(winners.length, 1);
    for (const result of race)
      if (result.status === "rejected")
        assert.match(result.reason.message, /409/);
    const active = winners[0].value;
    writes++;
    async function send() {
      assert(await dispatch(pool, bus.channel, queue));
      const msg = await bus.channel.get(queue, { noAck: false });
      assert(msg);
      return msg;
    }
    const cancelled = await send();
    await consume(pool, bus.channel, cancelled);
    assert.equal(
      (await a.request(url)).find((j) => j.id === job.id).state,
      "CANCELLED",
    );
    const msg = await send();
    assert.equal((await claim(pool, msg.properties.messageId)).id, active.id);
    // Lose the consumer connection after committing VALIDATING and before acknowledging.
    await bus.conn.close();
    bus = await open();
    await topology(bus.channel, queue);
    let replay;
    for (let n = 0; !replay && n < 30; n++) {
      replay = await bus.channel.get(queue, { noAck: false });
      if (!replay) await delay(100);
    }
    assert(replay?.fields.redelivered);
    await consume(pool, bus.channel, replay);
    bus.channel.sendToQueue(queue, replay.content, {
      messageId: replay.properties.messageId,
      persistent: true,
    });
    await bus.channel.waitForConfirms();
    await consume(
      pool,
      bus.channel,
      await bus.channel.get(queue, { noAck: false }),
    );
    const state = async (id) => (await a.request(url)).find((j) => j.id === id);
    assert.deepEqual(
      (await state(active.id)).history.map((h) => h.state),
      ["QUEUED", "VALIDATING", "AWAITING_APPROVAL"],
    );
    await cancel(active.id);
    const bad = await push();
    writes++;
    await pool.query(
      "UPDATE delivery.job SET template='unrecognized' WHERE id=$1",
      [bad.id],
    );
    for (const wait of [0, 1100, 2100]) {
      await delay(wait);
      await consume(pool, bus.channel, await send());
    }
    assert.equal((await state(bad.id)).state, "FAILED");
    assert(await dispatch(pool, bus.channel, queue));
    const dead = await bus.channel.get(queue + ".dead", { noAck: true });
    assert.equal(dead.properties.correlationId, bad.id);
    const retry = await a.request(url, {
      environment,
      request: randomUUID(),
      previous: bad.id,
    });
    writes++;
    await pool.query(
      "UPDATE delivery.job SET expires=now()-interval '1 minute' WHERE id=$1",
      [retry.id],
    );
    await expire(pool);
    assert.equal((await state(retry.id)).state, "FAILED");
    console.log(
      "PASS: viewer denial, idempotency, exclusive environment, cancellation, redelivery after connection loss, duplicate consumer, backoff, dead letters, retry and expiration",
    );
    return writes;
  } finally {
    await pool.end();
    await bus.channel.deleteQueue(queue);
    await bus.channel.deleteQueue(queue + ".dead");
    await bus.conn.close();
  }
}
