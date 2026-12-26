import {
  Controller,
  Post,
  Body,
  Req,
  Res,
  Get,
  UnauthorizedException,
  HttpException,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { createTransport } from "nodemailer";
import { z } from "zod";
import {
  Campus,
  hash,
  derive,
  secret,
  env,
  origin,
  sessionKey,
  cookieName,
} from "./runtime.js";
const password = z.string().min(12).max(128);
const login = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password,
});
const cookie = { httpOnly: true, path: "/", sameSite: "strict" as const };
const attempts = new Map<string, { count: number; until: number }>();
function limit(key: string) {
  const now = Date.now();
  for (const [id, item] of attempts) if (now > item.until) attempts.delete(id);
  const item = attempts.get(key) || { count: 0, until: now + 60000 };
  if (++item.count > 8)
    throw new HttpException("Try again in one minute.", 429);
  attempts.set(key, item);
}
@Controller("api")
export class Identity {
  constructor(private db: Campus) {}
  @Get("me") async me(@Req() req: Request) {
    try {
      return await this.db.accountFor(req, false);
    } catch (e) {
      if (e instanceof UnauthorizedException) return { id: null };
      throw e;
    }
  }
  @Post("register") async register(@Body() body: unknown) {
    const data = login.parse(body);
    limit("mail:" + data.email);
    const password = await derive(data.password);
    const code = secret();
    const fields = {
      password,
      verificationHash: hash(code),
      verificationExpiry: new Date(Date.now() + 3600000),
    };
    const send = await this.db.$transaction(async (tx) => {
      const row = await tx.account.upsert({
        where: { email: data.email },
        update: {},
        create: { email: data.email, ...fields },
      });
      if (row.verified || row.staffOf) return false;
      return !!(
        await tx.account.updateMany({
          where: { id: row.id, verified: false },
          data: fields,
        })
      ).count;
    });
    if (send) {
      try {
        await createTransport({
          host: env.CAMPUS_SMTP,
          port: env.CAMPUS_SMTP === "127.0.0.1" ? 1026 : 1025,
          connectionTimeout: 3500,
        }).sendMail({
          from: "CampusFlow <orders@campus.test>",
          to: data.email,
          subject: "Verify your CampusFlow account",
          text:
            "Confirm your registration password using this link within an hour.\n\n" +
            origin +
            "/#verify=" +
            code,
        });
      } catch {
        throw new ServiceUnavailableException(
          "Campus inbox unavailable. Retry registration.",
        );
      }
    }
    return { ok: true };
  }
  @Post("verify") async verify(@Body() body: unknown) {
    const data = z
      .strictObject({ code: z.string().regex(/^[a-f0-9]{64}$/), password })
      .parse(body);
    const where = {
      verificationHash: hash(data.code),
      verified: false,
      verificationExpiry: { gt: new Date() },
    };
    const row = await this.db.account.findFirst({ where });
    const invalid = () =>
      new BadRequestException(
        "Check your password and use the most recent link.",
      );
    if (!row) throw invalid();
    limit("verify:" + row.id);
    if (!(await matches(data.password, row.password))) throw invalid();
    if (
      !(
        await this.db.account.updateMany({
          where,
          data: {
            verified: true,
            verificationHash: null,
            verificationExpiry: null,
          },
        })
      ).count
    )
      throw invalid();
    return { ok: true };
  }
  @Post("login") async signIn(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = login.parse(body);
    limit("login:" + data.email);
    const user = await this.db.account.findUnique({
      where: { email: data.email },
    });
    if (!(await matches(data.password, user?.password)) || !user?.verified)
      throw new UnauthorizedException(
        "Check your email, password and verification status.",
      );
    const raw = secret(),
      expiresAt = new Date(Date.now() + 43200000);
    await this.db.$transaction([
      this.db.session.deleteMany({ where: { hash: sessionKey(req) } }),
      this.db.session.create({
        data: { accountId: user.id, hash: hash(raw), expiresAt },
      }),
    ]);
    res.cookie(cookieName, raw, { ...cookie, expires: expiresAt });
    return { ok: true };
  }
  @Post("logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.db.session.deleteMany({ where: { hash: sessionKey(req) } });
    res.clearCookie(cookieName, cookie);
    return { ok: true };
  }
}
async function matches(value: string, stored?: string) {
  const actual = await derive(value, stored?.split(":")[0]);
  return !!stored && timingSafeEqual(Buffer.from(actual), Buffer.from(stored));
}
