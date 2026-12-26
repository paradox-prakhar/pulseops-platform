import {
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHmac, randomBytes, argon2, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createTransport } from "nodemailer";
import { createClient } from "redis";
import { parse } from "cookie";
import type { Request, Response } from "express";
import type { Prisma, Session } from "./generated/client.js";
import { PrismaClient } from "./generated/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";

export const env = z
  .object({
    WEB_ORIGIN: z.enum(["http://127.0.0.1:3000", "http://127.0.0.1:3300"]),
    DATABASE_URL: z.url(),
    SESSION_SECRET: z.string().min(48),
    PROFILE: z.enum(["lite", "windows", "standard"]),
    MAIL_DIR: z.string().min(1),
    REDIS_PASSWORD: z.string().min(32),
  })
  .parse(process.env);
export const token = () => randomBytes(32).toString("hex");
export const digest = (value: string) =>
  createHmac("sha256", env.SESSION_SECRET).update(value).digest("hex");
export const expires = (minutes: number) =>
  new Date(Date.now() + minutes * 60000);
export const key = (req: Request) =>
  digest(parse(req.headers.cookie || "").pulse_session || "");
export const idle = 1800;
export function passwordHash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  return new Promise<string>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        parallelism: 1,
        tagLength: 32,
        memory: 32768,
        passes: 3,
      },
      (err, result) =>
        err ? reject(err) : resolve(salt + ":" + result.toString("hex")),
    ),
  );
}
export async function matches(password: string, stored?: string) {
  const hash = await passwordHash(password, stored?.split(":")[0]);
  return !!stored && timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}
@Injectable()
export class Store extends PrismaClient {
  redis =
    env.PROFILE !== "windows"
      ? createClient({
          socket: {
            host: env.PROFILE === "standard" ? "redis" : "127.0.0.1",
            port: env.PROFILE === "standard" ? 6379 : 56379,
            connectTimeout: 2500,
            reconnectStrategy: (retries) => Math.min(2000, 200 * (1 + retries)),
          },
          password: env.REDIS_PASSWORD,
          disableOfflineQueue: true,
        })
      : null;
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        options: "-c timezone=UTC",
        connectionTimeoutMillis: 3000,
        max: 6,
      }),
    });
  }
  async onModuleInit() {
    await this.$connect();
    this.redis?.on("error", () => console.error("Session store unavailable"));
    await this.redis?.connect();
  }
  async onModuleDestroy() {
    this.redis?.destroy();
    await this.$disconnect();
  }
  async authenticate(req: Request, touch = true) {
    const hash = key(req);
    const row = await this.sessionRow(hash);
    if (
      !row ||
      (this.redis && (await this.redis.get("sid:" + hash)) !== row.userId)
    )
      throw new UnauthorizedException("Please sign in again.");
    if (touch) {
      await this.sessionTouch(hash);
      await this.redis?.expire("sid:" + hash, idle);
    }
    return row;
  }
  async rotate(tx: Prisma.TransactionClient, s: Session, renew = false) {
    const raw = token();
    const changed = await tx.session.updateMany({
      where: { hash: s.hash, userId: s.userId, expiresAt: { gt: new Date() } },
      data: { hash: digest(raw), createdAt: renew ? new Date() : s.createdAt },
    });
    if (!changed.count)
      throw new UnauthorizedException("Please sign in again.");
    return raw;
  }
  async present(res: Response, s: Session, raw: string) {
    await this.redis?.del("sid:" + s.hash);
    await this.redis?.set("sid:" + digest(raw), s.userId, { EX: idle });
    res.cookie("pulse_session", raw, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      expires: s.expiresAt,
    });
  }
  private sessionRow(hash: string) {
    return this.session.findFirst({
      where: {
        hash,
        expiresAt: { gt: new Date() },
        lastSeen: { gt: expires(-idle / 60) },
      },
      include: { user: { select: { email: true } } },
    });
  }
  private sessionTouch(hash: string) {
    return this.session.updateMany({
      where: { hash },
      data: { lastSeen: new Date() },
    });
  }
  async revoke(userId: string, hash?: string) {
    const where = { userId, hash };
    const rows = await this.session.findMany({ where, select: { hash: true } });
    await this.session.deleteMany({ where });
    if (rows.length)
      await this.redis?.del(rows.map((row) => "sid:" + row.hash));
  }
  async send(
    email: string,
    action: "verify-email" | "reset-password" | "invite",
    code: string,
  ) {
    const subject = {
      "verify-email": "Verify your PulseOps email",
      "reset-password": "Reset your PulseOps password",
      invite: "Join your PulseOps organization",
    }[action];
    const text = subject + "\n\n" + env.WEB_ORIGIN + "/" + action + "#" + code;
    try {
      if (env.PROFILE !== "windows")
        await createTransport({
          host: env.PROFILE === "standard" ? "mailpit" : "127.0.0.1",
          port: 1025,
          connectionTimeout: 3000,
        }).sendMail({
          from: "PulseOps <local@pulseops.test>",
          to: email,
          subject,
          text,
        });
      else {
        await mkdir(env.MAIL_DIR, { recursive: true });
        await writeFile(
          join(env.MAIL_DIR, Date.now() + "-" + token().slice(0, 8) + ".txt"),
          "To: " + email + "\n" + text,
          { mode: 0o600 },
        );
      }
    } catch {
      throw new ServiceUnavailableException(
        "Could not deliver local mail. Check your mail configuration and retry.",
      );
    }
  }
}
