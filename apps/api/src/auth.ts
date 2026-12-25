import {
  Controller,
  Post,
  Get,
  Delete,
  Req,
  Res,
  Body,
  Param,
  UnauthorizedException,
  BadRequestException,
  HttpException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  Store,
  key,
  token,
  digest,
  expires,
  passwordHash,
  matches,
  idle,
} from "./store.js";
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(12).max(128);
const credentials = z.strictObject({ email, password });
export const codeSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
const invalid = () =>
  new BadRequestException("Link is invalid or expired. Request a new link.");
const attempts = new Map<string, number[]>();
export function limit(key: string, max = 8) {
  const now = Date.now();
  for (const [id, values] of attempts)
    if (values.at(-1)! < now - 60000) attempts.delete(id);
  const list = (attempts.get(key) || []).filter((t) => t > now - 60000);
  if (list.length >= max)
    throw new HttpException("Too many attempts. Try again in a minute.", 429);
  attempts.set(key, [...list, now]);
}
const options = {
  httpOnly: true,
  sameSite: "strict" as const,
  path: "/",
  secure: false,
};
@Controller("api/v1")
export class Auth {
  constructor(private db: Store) {}
  async issue(
    user: { id: string; email: string },
    purpose: "VERIFY" | "RESET",
    pendingPassword?: string,
  ) {
    const raw = token();
    const data = {
      hash: digest(raw),
      expiresAt: expires(purpose === "VERIFY" ? 60 : 15),
    };
    await this.db.$transaction(async (tx) => {
      if (
        pendingPassword &&
        !(
          await tx.user.updateMany({
            where: { id: user.id, verified: false },
            data: { password: pendingPassword },
          })
        ).count
      )
        return;
      await tx.code.upsert({
        where: { userId_purpose: { userId: user.id, purpose } },
        create: { ...data, userId: user.id, purpose },
        update: data,
      });
    });
    await this.db.send(
      user.email,
      purpose === "VERIFY" ? "verify-email" : "reset-password",
      raw,
    );
  }
  @Post("register") async register(@Body() input: unknown) {
    const data = credentials.parse(input);
    limit("mail:" + data.email, 4);
    const hash = await passwordHash(data.password);
    const user = await this.db.user.upsert({
      where: { email: data.email },
      create: { email: data.email, password: hash },
      update: {},
    });
    if (!user.verified) await this.issue(user, "VERIFY", hash);
    return { ok: true };
  }
  @Post("resend-verification") async resend(@Body() input: unknown) {
    const data = z.strictObject({ email }).parse(input);
    limit("mail:" + data.email, 4);
    const user = await this.db.user.findUnique({ where: data });
    if (user && !user.verified) await this.issue(user, "VERIFY");
    return { ok: true };
  }
  @Post("reauth") async reauth(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    const s = await this.db.authenticate(req);
    limit("reauth:" + s.userId);
    const data = z.strictObject({ password }).parse(input);
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: s.userId },
    });
    if (!(await matches(data.password, user.password)))
      throw new BadRequestException("Incorrect password.");
    const raw = await this.db.$transaction((tx) => this.db.rotate(tx, s, true));
    await this.db.present(res, s, raw);
    return { ok: true };
  }
  @Post("forgot-password") async forgot(@Body() input: unknown) {
    const data = z.strictObject({ email }).parse(input);
    limit("mail:" + data.email, 4);
    const user = await this.db.user.findUnique({ where: data });
    if (user?.verified) await this.issue(user, "RESET");
    return { ok: true };
  }
  @Post("verify-email") async verify(@Body() input: unknown) {
    const data = codeSchema.extend({ password }).parse(input);
    const code = await this.db.code.findUnique({
      where: { hash: digest(data.token) },
      include: { user: true },
    });
    if (
      !code ||
      code.purpose !== "VERIFY" ||
      !(await matches(data.password, code.user.password))
    )
      throw new BadRequestException(
        "Check your verification link and registration password.",
      );
    return this.consume(data.token);
  }
  @Post("reset-password") reset(@Body() input: unknown) {
    const data = codeSchema.extend({ password }).parse(input);
    return this.consume(data.token, data.password);
  }
  async consume(raw: string, newPassword?: string) {
    const hash = digest(raw);
    const password = newPassword ? await passwordHash(newPassword) : undefined;
    const sessions = await this.db.$transaction(async (tx) => {
      const code = await tx.code.findFirst({
        where: {
          hash,
          purpose: password ? "RESET" : "VERIFY",
          expiresAt: { gt: new Date() },
        },
      });
      if (!code || !(await tx.code.deleteMany({ where: { hash } })).count)
        throw invalid();
      const userId = code.userId;
      await tx.user.update({
        where: { id: userId },
        data: password ? { password } : { verified: true },
      });
      if (!password) return [];
      const sessions = await tx.session.findMany({ where: { userId } });
      await tx.session.deleteMany({ where: { userId } });
      return sessions;
    });
    if (sessions.length)
      await this.db.redis?.del(sessions.map((s) => "sid:" + s.hash));
    return { ok: true };
  }
  @Post("login") async login(
    @Body() input: unknown,
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
  ) {
    const data = credentials.parse(input);
    limit("login:" + data.email);
    const user = await this.db.user.findUnique({
      where: { email: data.email },
    });
    if (!(await matches(data.password, user?.password)) || !user?.verified)
      throw new UnauthorizedException(
        "Check your credentials and verify your email.",
      );
    const raw = token(),
      hash = digest(raw);
    await this.db.$transaction(
      async (tx) => {
        await tx.session.deleteMany({ where: { hash: key(req) } });
        const current = await tx.user.findFirst({
          where: { id: user.id, password: user.password },
        });
        if (!current) throw new UnauthorizedException();
        await tx.session.create({
          data: { hash, userId: user.id, expiresAt: expires(720) },
        });
      },
      { isolationLevel: "Serializable" },
    );
    await this.db.redis?.del("sid:" + key(req));
    await this.db.redis?.set("sid:" + hash, user.id, { EX: idle });
    res.cookie("pulse_session", raw, { ...options, maxAge: 43200000 });
    return { ok: true };
  }
  @Get("me") async me(@Req() req: Request) {
    const s = await this.db.authenticate(req);
    const groups = await this.db.membership.findMany({
      where: { userId: s.userId },
      include: { org: true },
      orderBy: { org: { createdAt: "asc" } },
    });
    return {
      email: s.user.email,
      orgs: groups.map((g) => ({ ...g.org, role: g.role })),
      profile: this.db.redis ? "lite" : "windows",
    };
  }
  @Get("sessions") async sessions(@Req() req: Request) {
    const s = await this.db.authenticate(req);
    return (
      await this.db.session.findMany({
        where: {
          userId: s.userId,
          expiresAt: { gt: new Date() },
          lastSeen: { gt: expires(-idle / 60) },
        },
      })
    ).map((r) => ({
      id: digest(r.hash),
      current: r.hash === s.hash,
      createdAt: r.createdAt,
      lastSeen: r.lastSeen,
    }));
  }
  @Delete("sessions/:id") async revoke(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    const s = await this.db.authenticate(req);
    const rows = await this.db.session.findMany({
      where: { userId: s.userId },
    });
    const target = rows.find((r) => digest(r.hash) === id);
    if (!target) throw invalid();
    await this.db.revoke(s.userId, target.hash);
    return { ok: true };
  }
  @Post("logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    const { all } = z
      .strictObject({ all: z.boolean().optional() })
      .parse(input);
    const s = await this.db.authenticate(req);
    await this.db.revoke(s.userId, all ? undefined : s.hash);
    res.clearCookie("pulse_session", options);
    return { ok: true };
  }
}
