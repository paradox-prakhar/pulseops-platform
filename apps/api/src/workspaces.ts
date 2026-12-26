import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Req,
  Res,
  ConflictException,
  Body,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { Store, token, digest, expires } from "./store.js";
import { email, codeSchema, limit } from "./auth.js";
import { allowed, type Permission } from "./policy.js";
import { cancelJob, checkIdle, enqueue, listJobs } from "./delivery.js";

const name = z.string().trim().min(2).max(60);
function recent(createdAt: Date) {
  if (createdAt < expires(-15))
    throw new ForbiddenException("Confirm your password to continue.");
}
const environmentName = z.enum(["Development", "Staging", "Production"]);
const project = z.strictObject({
  name,
  description: z.string().trim().max(250).default(""),
});
@Controller("api/v1/orgs")
export class Workspaces {
  constructor(private db: Store) {}
  async scope(req: Request, action: Permission) {
    const { userId, createdAt } = await this.db.authenticate(req);
    const orgId = z.uuid().parse(req.params.org);
    const member = await this.db.membership.findUnique({
      where: { orgId_userId: { orgId, userId } },
    });
    if (!member || !allowed(member.role, action))
      throw new ForbiddenException("Access denied for this organization.");
    return { orgId, actorId: userId, role: member.role, createdAt };
  }
  @Get(":org/projects/:id/deployments") async jobs(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    return listJobs(this.db, (await this.scope(req, "read")).orgId, id);
  }
  @Post(":org/projects/:id/deployments") async queue(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return enqueue(this.db, await this.scope(req, "edit"), id, body);
  }
  @Post(":org/projects/:id/deployments/:job/cancel") async cancelDeployment(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("job") job: string,
  ) {
    return cancelJob(this.db, await this.scope(req, "edit"), id, job);
  }
  @Post() async create(
    @Req() req: Request,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const s = await this.db.authenticate(req);
    const { userId } = s;
    const data = z.strictObject({ name }).parse(body);
    const [org, raw] = await this.db.$transaction(
      async (tx) =>
        [
          await tx.organization.create({
            data: {
              ...data,
              members: { create: { userId, role: "OWNER" } },
              audit: {
                create: {
                  actorId: userId,
                  action: "organization.created",
                  subject: data.name,
                },
              },
            },
          }),
          await this.db.rotate(tx, s),
        ] as const,
    );
    await this.db.present(res, s, raw);
    return org;
  }
  @Get(":org/team") async team(@Req() req: Request) {
    const { orgId } = await this.scope(req, "read");
    const rows = await this.db.membership.findMany({
      where: { orgId },
      include: { user: { select: { email: true } } },
    });
    return rows.map((m) => ({
      id: m.userId,
      role: m.role,
      email: m.user.email,
    }));
  }
  @Post(":org/invite") async invite(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { orgId, actorId, role, createdAt } = await this.scope(req, "invite");
    recent(createdAt);
    const data = z
      .strictObject({ email, role: z.enum(["ADMIN", "DEVELOPER", "VIEWER"]) })
      .parse(body);
    if (role === "ADMIN" && data.role === "ADMIN")
      throw new ForbiddenException();
    limit("invites:" + actorId);
    if (
      await this.db.membership.findFirst({
        where: { orgId, user: { email: data.email } },
      })
    )
      throw new ConflictException("This account is already a member.");
    if (
      role === "ADMIN" &&
      (await this.db.invitation.findFirst({
        where: { orgId, email: data.email, role: "ADMIN" },
      }))
    )
      throw new ForbiddenException();
    const raw = token();
    const fields = {
      hash: digest(raw),
      expiresAt: expires(1440),
      role: data.role,
    };
    await this.db.$transaction([
      this.db.invitation.upsert({
        where: { orgId_email: { orgId, email: data.email } },
        create: { orgId, email: data.email, ...fields },
        update: fields,
      }),
      this.db.auditEvent.create({
        data: {
          orgId,
          actorId,
          action: "invitation.created",
          subject: data.email + " · " + data.role,
        },
      }),
    ]);
    await this.db.send(data.email, "invite", raw);
    return { ok: true };
  }
  @Post("accept") async accept(
    @Req() req: Request,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const s = await this.db.authenticate(req);
    const hash = digest(codeSchema.parse(body).token);
    const result = await this.db.$transaction(async (tx) => {
      const invite = await tx.invitation.findFirst({
        where: { hash, email: s.user.email, expiresAt: { gt: new Date() } },
      });
      if (
        !invite ||
        !(await tx.invitation.deleteMany({ where: { hash } })).count
      )
        throw new BadRequestException(
          "Invitation expired or unavailable for this account.",
        );
      const { orgId, role } = invite;
      await tx.membership.create({ data: { orgId, role, userId: s.userId } });
      await tx.auditEvent.create({
        data: {
          orgId,
          actorId: s.userId,
          action: "member.joined",
          subject: role,
        },
      });
      return { id: orgId, raw: await this.db.rotate(tx, s) };
    });
    await this.db.present(res, s, result.raw);
    res.locals.org = result.id;
    return { id: result.id };
  }
  @Get(":org/invitations") async invitations(@Req() req: Request) {
    const { orgId } = await this.scope(req, "invite");
    return this.db.invitation.findMany({
      where: { orgId, expiresAt: { gt: new Date() } },
      select: { role: true, email: true, expiresAt: true },
      orderBy: { expiresAt: "desc" },
    });
  }
  @Delete(":org/invitations") async cancel(
    @Req() req: Request,
    @Body() input: unknown,
  ) {
    const { orgId, actorId, role, createdAt } = await this.scope(req, "invite");
    recent(createdAt);
    const data = z.strictObject({ email }).parse(input);
    return this.db.$transaction(async (tx) => {
      const removed = await tx.invitation.deleteMany({
        where: {
          orgId,
          email: data.email,
          role: role === "OWNER" ? undefined : { not: "ADMIN" },
        },
      });
      if (!removed.count)
        throw new ForbiddenException("Invitation unavailable.");
      await tx.auditEvent.create({
        data: {
          orgId,
          actorId,
          action: "invitation.revoked",
          subject: data.email,
        },
      });
      return { ok: true };
    });
  }
  @Patch(":org/team/:id") async change(
    @Req() req: Request,
    @Param("id") raw: string,
    @Body() input: unknown,
  ) {
    const { orgId, actorId, createdAt } = await this.scope(req, "invite");
    recent(createdAt);
    const userId = z.uuid().parse(raw);
    const { role } = z
      .strictObject({
        role: z.enum(["OWNER", "ADMIN", "DEVELOPER", "VIEWER", "REMOVE"]),
      })
      .parse(input);
    const revoked = await this.db.$transaction(async (tx) => {
      // Serialize membership decisions before counting owners, including concurrent demotions.
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${orgId}::uuid FOR UPDATE`;
      const actor = await tx.membership.findUnique({
        where: { orgId_userId: { orgId, userId: actorId } },
      });
      const where = { orgId_userId: { orgId, userId } };
      const member = await tx.membership.findUniqueOrThrow({
        where,
        include: { user: { select: { email: true } } },
      });
      if (
        !actor ||
        (actor.role !== "OWNER" &&
          (actor.role !== "ADMIN" ||
            ["ADMIN", "OWNER"].includes(member.role) ||
            ["ADMIN", "OWNER"].includes(role)))
      )
        throw new ForbiddenException();
      if (member.role === role)
        throw new ConflictException("Role is unchanged.");
      if (
        member.role === "OWNER" &&
        (await tx.membership.count({ where: { orgId, role: "OWNER" } })) <= 1
      )
        throw new ConflictException("Assign another owner first.");
      if (role === "REMOVE") await tx.membership.delete({ where });
      else await tx.membership.update({ where, data: { role } });
      await tx.auditEvent.create({
        data: {
          orgId,
          actorId,
          action: role === "REMOVE" ? "member.removed" : "member.role_changed",
          subject: member.user.email + " · " + member.role + " → " + role,
        },
      });
      const rows = await tx.session.findMany({
        where: { userId },
        select: { hash: true },
      });
      await tx.session.deleteMany({ where: { userId } });
      return rows;
    });
    if (revoked.length)
      await this.db.redis?.del(revoked.map((row) => "sid:" + row.hash));
    return { ok: true };
  }
  @Patch(":org/projects/:id/environments/:environmentId") async editEnvironment(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("environmentId") env: string,
    @Body() input: unknown,
  ) {
    const { orgId, actorId } = await this.scope(req, "edit");
    const projectId = z.uuid().parse(id),
      environmentId = z.uuid().parse(env);
    const { name } = z.strictObject({ name: environmentName }).parse(input);
    return this.db.$transaction(async (tx) => {
      const where = { id: environmentId, orgId, projectId };
      await checkIdle(tx, orgId, projectId, environmentId);
      const before = await tx.environment.findFirstOrThrow({
        where,
        include: { project: true },
      });
      const updated = await tx.environment.update({ where, data: { name } });
      await tx.auditEvent.create({
        data: {
          orgId,
          actorId,
          action: "environment.renamed",
          subject: before.project.name + " / " + before.name + " → " + name,
        },
      });
      return updated;
    });
  }
  @Get(":org/audit") async audit(@Req() req: Request) {
    const { orgId } = await this.scope(req, "audit");
    const events = await this.db.auditEvent.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const members = await this.db.membership.findMany({
      where: { orgId, userId: { in: events.map((e) => e.actorId) } },
      select: { userId: true, user: { select: { email: true } } },
    });
    const addresses = new Map(members.map((m) => [m.userId, m.user.email]));
    return events.map((e) => ({
      ...e,
      actor: addresses.get(e.actorId) ?? "Former member",
    }));
  }
  @Get(":org/projects") async list(@Req() req: Request) {
    const { orgId } = await this.scope(req, "read");
    return this.db.project.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
      include: { environments: true },
    });
  }
  @Post(":org/projects") async createProject(
    @Req() req: Request,
    @Body() input: unknown,
  ) {
    const { orgId, actorId } = await this.scope(req, "edit");
    const { environment, ...data } = project
      .extend({ environment: environmentName })
      .parse(input);
    return this.db.$transaction(async (tx) => {
      const p = await tx.project.create({ data: { ...data, orgId } });
      await tx.environment.create({
        data: { projectId: p.id, orgId, name: environment },
      });
      await tx.auditEvent.create({
        data: { orgId, actorId, action: "project.created", subject: p.name },
      });
      return p;
    });
  }
  @Post(":org/projects/:id/environments") async addEnvironment(
    @Req() req: Request,
    @Param("id") raw: string,
    @Body() input: unknown,
  ) {
    const { orgId, actorId } = await this.scope(req, "edit");
    const projectId = z.uuid().parse(raw);
    const { name } = z.strictObject({ name: environmentName }).parse(input);
    return this.db.$transaction(async (tx) => {
      const project = await tx.project.findUniqueOrThrow({
        where: { orgId_id: { orgId, id: projectId } },
      });
      const environment = await tx.environment.create({
        data: { orgId, projectId, name },
      });
      await tx.auditEvent.create({
        data: {
          orgId,
          actorId,
          action: "environment.created",
          subject: project.name + " / " + name,
        },
      });
      return environment;
    });
  }
  @Patch(":org/projects/:id") async edit(
    @Req() req: Request,
    @Body() input: unknown,
    @Param("id") raw: string,
  ) {
    const { orgId, actorId } = await this.scope(req, "edit");
    const id = z.uuid().parse(raw);
    const data = project.parse(input);
    const [p] = await this.db.$transaction([
      this.db.project.update({ where: { orgId_id: { orgId, id } }, data }),
      this.db.auditEvent.create({
        data: { orgId, actorId, action: "project.updated", subject: data.name },
      }),
    ]);
    return p;
  }
  @Delete(":org/projects/:id") async remove(
    @Req() req: Request,
    @Param("id") raw: string,
  ) {
    const { orgId, actorId } = await this.scope(req, "delete");
    const id = z.uuid().parse(raw);
    return this.db.$transaction(async (tx) => {
      await checkIdle(tx, orgId, id);
      const p = await tx.project.delete({ where: { orgId_id: { orgId, id } } });
      await tx.auditEvent.create({
        data: { orgId, actorId, action: "project.deleted", subject: p.name },
      });
      return { ok: true };
    });
  }
}
