import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Req,
  Body,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { Store, token, digest, expires } from "./store.js";
import { email, codeSchema, limit } from "./auth.js";
import { allowed, type Permission } from "./policy.js";

const name = z.string().trim().min(2).max(60);
const environmentName = z.enum(["Development", "Staging", "Production"]);
const project = z.strictObject({
  name,
  description: z.string().trim().max(250).default(""),
});
@Controller("api/v1/orgs")
export class Workspaces {
  constructor(private db: Store) {}
  async scope(req: Request, action: Permission) {
    const { userId } = await this.db.authenticate(req);
    const orgId = z.uuid().parse(req.params.org);
    const member = await this.db.membership.findUnique({
      where: { orgId_userId: { orgId, userId } },
    });
    if (!member || !allowed(member.role, action))
      throw new ForbiddenException("Access denied for this organization.");
    return { orgId, actorId: userId, role: member.role };
  }
  @Post() async create(@Req() req: Request, @Body() body: unknown) {
    const { userId } = await this.db.authenticate(req);
    const data = z.strictObject({ name }).parse(body);
    return this.db.organization.create({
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
    });
  }
  @Get(":org/team") async team(@Req() req: Request) {
    const { orgId } = await this.scope(req, "read");
    const rows = await this.db.membership.findMany({
      where: { orgId },
      include: { user: { select: { email: true } } },
    });
    return rows.map((m) => ({ role: m.role, email: m.user.email }));
  }
  @Post(":org/invite") async invite(
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const { orgId, actorId, role } = await this.scope(req, "invite");
    const data = z
      .strictObject({ email, role: z.enum(["ADMIN", "DEVELOPER", "VIEWER"]) })
      .parse(body);
    if (role === "ADMIN" && data.role === "ADMIN")
      throw new ForbiddenException();
    limit("invites:" + actorId);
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
          subject: data.role,
        },
      }),
    ]);
    await this.db.send(data.email, "invite", raw);
    return { ok: true };
  }
  @Post("accept") async accept(@Req() req: Request, @Body() body: unknown) {
    const s = await this.db.authenticate(req);
    const hash = digest(codeSchema.parse(body).token);
    return this.db.$transaction(async (tx) => {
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
      return { id: orgId };
    });
  }
  @Get(":org/audit") async audit(@Req() req: Request) {
    const { orgId } = await this.scope(req, "audit");
    return this.db.auditEvent.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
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
      const p = await tx.project.delete({ where: { orgId_id: { orgId, id } } });
      await tx.auditEvent.create({
        data: { orgId, actorId, action: "project.deleted", subject: p.name },
      });
      return { ok: true };
    });
  }
}
