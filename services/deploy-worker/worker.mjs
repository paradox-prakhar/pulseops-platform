import pg from "pg";
import amqp from "amqplib";
import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

export const brokerOptions = (hostname = "rabbitmq", port = 5672) => ({
  protocol: "amqp",
  hostname,
  port,
  username: "deploy",
  password: process.env.RABBITMQ_PASSWORD,
  heartbeat: 12,
});
export async function connect(options) {
  const conn = await amqp.connect(options);
  const channel = await conn.createConfirmChannel();
  return { conn, channel };
}
export async function topology(channel, queue) {
  await channel.assertQueue(queue + ".dead", { durable: true });
  await channel.assertQueue(queue, {
    durable: true,
    deadLetterExchange: "",
    deadLetterRoutingKey: queue + ".dead",
  });
  await channel.prefetch(1);
}
async function transaction(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
// Publisher confirms can race a crash before commit. Consumers deduplicate by outbox ID.
export async function dispatch(pool, ch, queue) {
  return transaction(pool, async (c) => {
    const {
      rows: [event],
    } = await c.query(
      "SELECT * FROM delivery.outbox WHERE published IS NULL AND due<=now() ORDER BY due LIMIT 1 FOR UPDATE SKIP LOCKED",
    );
    if (!event) return false;
    ch.sendToQueue(
      queue + (event.dead ? ".dead" : ""),
      Buffer.from(JSON.stringify({ version: 1, id: event.id })),
      {
        persistent: true,
        messageId: event.id,
        correlationId: event.job,
        contentType: "application/json",
      },
    );
    await ch.waitForConfirms();
    await c.query("UPDATE delivery.outbox SET published=now() WHERE id=$1", [
      event.id,
    ]);
    return true;
  });
}
async function history(c, job, state, note) {
  await c.query("UPDATE delivery.job SET state=$2 WHERE id=$1", [job, state]);
  await c.query(
    "INSERT INTO delivery.history(job,state,note) VALUES($1,$2,$3)",
    [job, state, note],
  );
}
async function getJob(c, id) {
  return (
    await c.query(
      "SELECT j.*,e.processed FROM delivery.outbox e JOIN delivery.job j ON j.id=e.job AND j.attempt=e.attempt WHERE e.id=$1 AND NOT e.dead AND e.published IS NOT NULL FOR UPDATE OF e,j",
      [id],
    )
  ).rows[0];
}
export async function claim(pool, id) {
  return transaction(pool, async (c) => {
    const job = await getJob(c, id);
    if (!job || job.processed || !["QUEUED", "VALIDATING"].includes(job.state))
      return null;
    if (job.state === "QUEUED")
      await history(
        c,
        job.id,
        "VALIDATING",
        "Checking local template and environment",
      );
    return job;
  });
}
function allowed(job) {
  return (
    job.template === "campusflow-v1" &&
    ["Development", "Staging", "Production"].includes(job.stage) &&
    job.target === job.environment
  );
}
export async function consume(pool, ch, msg) {
  let event;
  try {
    event = JSON.parse(msg.content.toString());
  } catch {
    event = null;
  }
  if (
    event?.version !== 1 ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(event.id) ||
    event.id !== msg.properties.messageId
  ) {
    ch.nack(msg, false, false);
    return;
  }
  if (await claim(pool, event.id)) {
    await transaction(pool, async (c) => {
      const job = await getJob(c, event.id);
      if (!job || job.processed || job.state !== "VALIDATING") return;
      if (allowed(job)) {
        await history(
          c,
          job.id,
          "AWAITING_APPROVAL",
          "Template and target accepted. Local GitOps approval is a separate operator step.",
        );
      } else if (job.attempt < 3) {
        await history(
          c,
          job.id,
          "QUEUED",
          "Validation failed. Retry scheduled.",
        );
        await c.query("UPDATE delivery.job SET attempt=attempt+1 WHERE id=$1", [
          job.id,
        ]);
        await c.query(
          "INSERT INTO delivery.outbox(job,attempt,due) VALUES($1,$2,now()+$3*interval '1 second')",
          [job.id, job.attempt + 1, 2 ** (job.attempt - 1)],
        );
      } else {
        await history(
          c,
          job.id,
          "FAILED",
          "Validation failed after three attempts. Sent to dead-letter outbox.",
        );
        await c.query(
          "INSERT INTO delivery.outbox(job,attempt,dead) VALUES ($1,$2,true)",
          [job.id, job.attempt],
        );
      }
      await c.query("UPDATE delivery.outbox SET processed=now() WHERE id=$1", [
        event.id,
      ]);
    });
  }
  ch.ack(msg);
}
export async function expire(pool) {
  await pool.query(`WITH expired AS (UPDATE delivery.job SET state='FAILED' WHERE expires<=now() AND state IN ('QUEUED','VALIDATING','AWAITING_APPROVAL') RETURNING id)
 INSERT INTO delivery.history(job,state,note) SELECT id,'FAILED','Reservation expired before release' FROM expired`);
}
async function run() {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 5000,
  });
  const { conn, channel } = await connect(brokerOptions());
  const queue = "pulseops.deploy.v1";
  const fail = () => {
    console.error(
      "Deployment worker lost a dependency. Unacknowledged work will be redelivered.",
    );
    process.exit(1);
  };
  conn.on("error", fail);
  conn.on("close", fail);
  channel.on("error", fail);
  channel.on("close", fail);
  pool.on("error", fail);
  await topology(channel, queue);
  await channel.consume(queue, (msg) =>
    msg ? consume(pool, channel, msg).catch(fail) : fail(),
  );
  let tick = 0;
  for (;;) {
    if (Date.now() > tick) {
      await expire(pool);
      await writeFile("/tmp/heartbeat", "ok");
      tick = Date.now() + 5000;
    }
    if (!(await dispatch(pool, channel, queue))) await delay(500);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(() => {
    console.error(
      "Worker startup or delivery failed. Check PostgreSQL and RabbitMQ readiness.",
    );
    process.exit(1);
  });
