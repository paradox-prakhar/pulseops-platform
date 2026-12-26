import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaClient } from "./generated/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { parse } from "cookie";
import type { Request } from "express";
import { createHash, randomBytes, argon2 } from "node:crypto";
import { promisify } from "node:util";
import { Server } from "socket.io";
import pg from "pg";
import { MeterProvider } from "@opentelemetry/sdk-metrics";
import { PrometheusExporter } from "@opentelemetry/exporter-prometheus";

export const env = z
  .object({
    CAMPUS_PORT: z.coerce.number().int().min(1024).max(65535).default(3200),
    CAMPUS_DB_HOST: z.string().default("127.0.0.1:55434"),
    CAMPUS_DB_PASSWORD: z.string().regex(/^[a-f0-9]{64}$/),
    CAMPUS_DB_NAME: z
      .string()
      .regex(/^(campusflow|test_[0-9a-f]+)$/)
      .default("campusflow"),
    CAMPUS_PUBLIC: z.string().min(1),
    CAMPUS_SMTP: z.string().default("127.0.0.1"),
    CAMPUS_BIND: z.enum(["127.0.0.1", "0.0.0.0"]).default("127.0.0.1"),
  })
  .parse(process.env);
export const origin = "http://127.0.0.1:" + env.CAMPUS_PORT;
export const hash = (text: string) =>
  createHash("sha256").update(text).digest("hex");
export const secret = () => randomBytes(32).toString("hex");
export const cookieName =
  env.CAMPUS_PORT === 3210 ? "campus_kind_sid" : "campus_sid";
export const sessionKey = (req: Request) =>
  hash(parse(req.headers.cookie || "")[cookieName] || "");
export async function derive(
  text: string,
  salt = randomBytes(16).toString("hex"),
) {
  const result = await promisify(argon2)("argon2id", {
    message: text,
    nonce: Buffer.from(salt, "hex"),
    memory: 32768,
    passes: 3,
    parallelism: 1,
    tagLength: 32,
  });
  return salt + ":" + result.toString("hex");
}
export const currentDay = (time = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(time);

const connectionString =
  "postgresql://campus_app:" +
  env.CAMPUS_DB_PASSWORD +
  "@" +
  env.CAMPUS_DB_HOST +
  "/" +
  env.CAMPUS_DB_NAME;
const invalidation = z.discriminatedUnion("type", [
  z.strictObject({ source: z.string(), type: z.literal("menu") }),
  z.strictObject({
    source: z.string(),
    type: z.literal("order"),
    canteenId: z.uuid(),
    accountId: z.uuid(),
  }),
]);
@Injectable()
export class Campus extends PrismaClient {
  io?: Server;
  private readonly source = secret();
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString,
        options: "-c timezone=UTC",
        max: 8,
        connectionTimeoutMillis: 3000,
      }),
    });
  }
  async accountFor(req: Request, touch = true) {
    const where = {
      hash: sessionKey(req),
      expiresAt: { gt: new Date() },
      lastSeen: { gt: new Date(Date.now() - 1800000) },
    };
    const session = await this.session.findFirst({
      where,
      select: { account: { select: { id: true, email: true, staffOf: true } } },
    });
    if (!session) throw new UnauthorizedException("Sign in to continue.");
    if (touch)
      await this.session.updateMany({ where, data: { lastSeen: new Date() } });
    return session.account;
  }
  async staff(req: Request) {
    const account = await this.accountFor(req);
    if (!account.staffOf)
      throw new ForbiddenException("Staff access required.");
    return account.staffOf;
  }
  // The connection stays dedicated to LISTEN. A reconnect also invalidates stale
  // sessions' views, with every data read still authorized by the REST handlers.
  async listenForChanges() {
    const client = new pg.Client({
      connectionString,
      connectionTimeoutMillis: 4000,
      keepAlive: true,
    });
    let retrying = false;
    const retry = () => {
      if (retrying) return;
      retrying = true;
      void client.end().catch(() => undefined);
      setTimeout(() => void this.listenForChanges(), 3000).unref();
    };
    client.on("error", retry);
    client.on("end", retry);
    client.on("notification", (msg) => {
      try {
        const data = invalidation.parse(JSON.parse(msg.payload || ""));
        if (data.source !== this.source) this.emitChange(data);
      } catch {
        /* Ignore unrelated or malformed notifications. */
      }
    });
    try {
      await client.connect();
      await client.query("LISTEN campus_changes");
      this.io?.emit("menu.changed");
    } catch {
      retry();
    }
  }
  private emitChange(data: z.infer<typeof invalidation>) {
    if (data.type === "menu") {
      this.io?.emit("menu.changed");
      return;
    }
    const { canteenId, accountId } = data;
    this.io
      ?.to("staff:" + canteenId)
      .to("student:" + accountId)
      .emit("order.status_changed");
  }
  changed(canteenId?: string, accountId?: string) {
    const source = this.source;
    const data: z.infer<typeof invalidation> =
      canteenId && accountId
        ? { source, type: "order", canteenId, accountId }
        : { source, type: "menu" };
    this.emitChange(data);
    // A relay outage cannot undo an already committed order. Polling remains active.
    void this
      .$queryRaw`SELECT pg_notify('campus_changes', ${JSON.stringify(data)})::text`.catch(
      () => relayFailures.add(1),
    );
  }
}
const reader = new PrometheusExporter({
  host:
    env.CAMPUS_PORT === 3210 && env.CAMPUS_BIND === "0.0.0.0"
      ? "0.0.0.0"
      : "127.0.0.1",
  port:
    env.CAMPUS_PORT === 3201 ? 9466 : env.CAMPUS_PORT === 3202 ? 9467 : 9465,
});
const meter = new MeterProvider({ readers: [reader] }).getMeter("campusflow");
const relayFailures = meter.createCounter("campus_relay_failures");
export const requests = meter.createCounter("campus_http_requests");
export const exportErrors = meter.createCounter("campus_export_errors");
export const latency = meter.createHistogram("campus_http_duration", {
  unit: "s",
  advice: {
    explicitBucketBoundaries: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  },
});
export const placed = meter.createCounter("campus_orders");
export const failed = meter.createCounter("campus_failed_orders");
export const completed = meter.createCounter("campus_completed_orders");
export const prep = meter.createHistogram("campus_preparation", { unit: "s" });
export const wait = meter.createHistogram("campus_wait", { unit: "s" });
export function registerQueue(db: Campus) {
  meter
    .createObservableGauge("campus_active_queue")
    .addCallback(async (result) => {
      const rows = await db.canteen.findMany({
        select: {
          id: true,
          _count: {
            select: {
              orders: {
                where: { status: { notIn: ["CANCELLED", "COMPLETED"] } },
              },
            },
          },
        },
      });
      for (const row of rows)
        result.observe(row._count.orders, { canteen: row.id });
    });
}
