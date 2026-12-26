import { ConflictException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import type { Store } from "./store.js";
import type { Prisma } from "./generated/client.js";

type Scope = { orgId: string; actorId: string };
type Job = {
  id: string;
  environment: string;
  state: string;
  previous: string | null;
};
const request = z.strictObject({
  request: z.uuid(),
  environment: z.uuid(),
  previous: z.uuid().optional(),
});
export async function listJobs(db: Store, org: string, raw: string) {
  const project = z.uuid().parse(raw);
  await db.project.findUniqueOrThrow({
    where: { orgId_id: { orgId: org, id: project } },
  });
  return db.$queryRaw`SELECT j.id,j.environment,j.state,j.stage,j.attempt,j.created,j.expires,j.previous,
 (SELECT json_agg(json_build_object('state',h.state,'note',h.note,'created',h.created) ORDER BY h.seq) FROM delivery.history h WHERE h.job=j.id) AS history
 FROM delivery.job j WHERE j.org=${org}::uuid AND j.project=${project}::uuid ORDER BY j.created DESC LIMIT 50`;
}
export async function enqueue(
  db: Store,
  { orgId, actorId }: Scope,
  raw: string,
  input: unknown,
) {
  const project = z.uuid().parse(raw);
  const { request: key, environment, previous } = request.parse(input);
  return db.$transaction(async (tx) => {
    const [target] = await tx.$queryRaw<
      { name: string }[]
    >`SELECT name FROM "Environment" WHERE id=${environment}::uuid AND "orgId"=${orgId}::uuid AND "projectId"=${project}::uuid FOR UPDATE`;
    if (!target) throw new NotFoundException("Environment unavailable.");
    if (previous) {
      const [prior] =
        (await tx.$queryRaw`SELECT id FROM delivery.job WHERE id=${previous}::uuid AND org=${orgId}::uuid AND environment=${environment}::uuid AND state='FAILED'`) as Job[];
      if (!prior)
        throw new ConflictException("Only failed requests can be retried.");
    }
    const [job] = await tx.$queryRaw<
      Job[]
    >`INSERT INTO delivery.job(org,project,environment,target,stage,actor,request,previous)
 VALUES (${orgId}::uuid,${project}::uuid,${environment}::uuid,${environment}::uuid,${target.name},${actorId}::uuid,${key}::uuid,${previous ?? null}::uuid)
 ON CONFLICT DO NOTHING RETURNING id,environment,state,previous`;
    if (!job) {
      const [existing] = await tx.$queryRaw<
        Job[]
      >`SELECT id,environment,state,previous FROM delivery.job WHERE org=${orgId}::uuid AND actor=${actorId}::uuid AND request=${key}::uuid`;
      if (
        existing &&
        existing.environment === environment &&
        existing.previous === (previous ?? null)
      )
        return existing;
      throw new ConflictException(
        "An active request or a reused request key prevents this deployment.",
      );
    }
    await tx.$executeRaw`INSERT INTO delivery.history(job,state,note) VALUES(${job.id}::uuid,'QUEUED','CampusFlow v1 requested')`;
    await tx.$executeRaw`INSERT INTO delivery.outbox(job,attempt) VALUES(${job.id}::uuid,1)`;
    await tx.auditEvent.create({
      data: {
        orgId,
        actorId,
        action: previous ? "deployment.retried" : "deployment.queued",
        subject: job.id,
      },
    });
    return job;
  });
}
export async function cancelJob(
  db: Store,
  { orgId, actorId }: Scope,
  raw: string,
  rawJob: string,
) {
  const project = z.uuid().parse(raw),
    id = z.uuid().parse(rawJob);
  return db.$transaction(async (tx) => {
    const changed =
      await tx.$executeRaw`UPDATE delivery.job SET state='CANCELLED' WHERE id=${id}::uuid AND org=${orgId}::uuid AND project=${project}::uuid AND state IN ('QUEUED','VALIDATING','AWAITING_APPROVAL')`;
    if (!changed)
      throw new ConflictException("Request unavailable or already closed.");
    await tx.$executeRaw`INSERT INTO delivery.history(job,state,note) VALUES (${id}::uuid,'CANCELLED','Cancelled by project editor')`;
    await tx.auditEvent.create({
      data: { orgId, actorId, action: "deployment.cancelled", subject: id },
    });
    return { id, state: "CANCELLED" };
  });
}
export async function checkIdle(
  tx: Prisma.TransactionClient,
  org: string,
  project: string,
  environment: string | null = null,
) {
  await tx.$queryRaw`SELECT id FROM "Environment" WHERE "orgId"=${org}::uuid AND "projectId"=${project}::uuid AND (${environment}::uuid IS NULL OR id=${environment}::uuid) ORDER BY id FOR UPDATE`;
  const active = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM delivery.job WHERE org=${org}::uuid AND project=${project}::uuid AND (${environment}::uuid IS NULL OR environment=${environment}::uuid) AND state IN ('QUEUED','VALIDATING','AWAITING_APPROVAL')`;
  if (active.length)
    throw new ConflictException("Cancel the active deployment request first.");
}
