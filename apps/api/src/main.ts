import "reflect-metadata";
import {
  Module,
  Controller,
  Get,
  HttpException,
  ServiceUnavailableException,
  type ArgumentsHost,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import helmet from "helmet";
import { Store, env } from "./store.js";
import { Auth, limit } from "./auth.js";
import { Workspaces } from "./workspaces.js";
import { live } from "./live.js";
@Controller()
class Health {
  constructor(private db: Store) {}
  @Get("health/live") live() {
    return { service: "control-api", status: "live" };
  }
  @Get("health/ready") async ready() {
    const start = performance.now();
    try {
      await this.db.$queryRaw`SELECT 1 FROM "Organization" LIMIT 1`;
      const databaseMs = performance.now() - start;
      if (this.db.redis) await this.db.redis.ping();
      return {
        status: "ready",
        databaseMs,
        profile: env.PROFILE,
        uptime: Math.floor(process.uptime()),
        memory: process.memoryUsage().rss,
        checkedAt: new Date(),
      };
    } catch {
      throw new ServiceUnavailableException("Dependency unavailable");
    }
  }
}
@Module({ controllers: [Health, Auth, Workspaces], providers: [Store] })
class AppModule {}
async function main() {
  const api = await NestFactory.create(AppModule);
  api.use(helmet());
  const notify = live(api.getHttpServer(), api.get(Store));
  api.use((req: Request, res: Response, next: NextFunction) => {
    const id = randomUUID();
    res.set({ "Cache-Control": "no-store", "X-Request-Id": id });
    res.on("finish", () =>
      console.log(
        JSON.stringify({
          time: new Date(),
          service: "control-api",
          id,
          method: req.method,
          status: res.statusCode,
        }),
      ),
    );
    if (!["GET", "HEAD"].includes(req.method)) {
      if (
        req.headers.origin !== env.WEB_ORIGIN ||
        req.headers["x-pulseops"] !== "1" ||
        !req.is("application/json")
      )
        return res
          .status(403)
          .json({ message: "Request origin or headers rejected." });
      try {
        limit("writes", 90);
        res.once("finish", () => {
          const org =
            res.locals.org ||
            req.path.match(/^\/api\/v1\/orgs\/([0-9a-f-]{36})\//)?.[1];
          if (org && res.statusCode < 300) void notify(org);
        });
      } catch {
        return res.status(429).json({ message: "Retry in one minute." });
      }
    }
    next();
  });
  api.useGlobalFilters({
    catch(error: unknown, host: ArgumentsHost) {
      const res = host.switchToHttp().getResponse<Response>();
      let status = 500,
        message = "Could not complete the request.";
      if (error instanceof HttpException) {
        status = error.getStatus();
        message = error.message;
      } else if (error instanceof ZodError) {
        status = 400;
        message = "Check your form fields and try again.";
      } else if (error && typeof error === "object" && "code" in error) {
        if (error.code === "P2002") {
          status = 409;
          message = "A record with these details already exists.";
        }
        if (error.code === "P2025") {
          status = 404;
          message = "Record not found.";
        }
      }
      if (status === 500)
        console.error(
          JSON.stringify({
            id: res.getHeader("X-Request-Id"),
            error: error instanceof Error ? error.name : "unknown",
          }),
        );
      res.status(status).json({ message });
    },
  });
  await api.listen(
    process.env.PULSEOPS_TEST_PORT === "4100" ? 4100 : 4000,
    env.PROFILE === "standard" ? "0.0.0.0" : "127.0.0.1",
  );
}
void main();
