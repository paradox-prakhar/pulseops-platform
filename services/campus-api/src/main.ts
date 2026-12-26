import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Module,
  Controller,
  Get,
  ServiceUnavailableException,
  HttpException,
  type ArgumentsHost,
} from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { Server } from "socket.io";
import { ZodError } from "zod";
import { randomUUID } from "node:crypto";
import helmet from "helmet";
import {
  Campus,
  env,
  origin,
  registerQueue,
  requests,
  latency,
} from "./runtime.js";
import { Orders } from "./orders.js";
import { Identity } from "./identity.js";
@Controller("health")
class Health {
  constructor(private db: Campus) {}
  @Get("live") live() {
    return { status: "live" };
  }
  @Get("ready") async ready() {
    try {
      await this.db.canteen.count();
      return { status: "ready", service: "campusflow" };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
@Module({ controllers: [Identity, Orders, Health], providers: [Campus] })
class CampusApp {}
const app = await NestFactory.create<NestExpressApplication>(CampusApp, {
  logger: ["error", "warn"],
});
const db = app.get(Campus);
registerQueue(db);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'", "'unsafe-inline'"],
        "connect-src": ["'self'", origin.replace("http:", "ws:")],
        "upgrade-insecure-requests": null,
        "frame-ancestors": ["'none'"],
      },
    },
    strictTransportSecurity: false,
  }),
);
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith("/api/")) {
    const id = randomUUID(),
      start = performance.now();
    res.set({ "Cache-Control": "no-store", "X-Request-ID": id });
    res.once("finish", () => {
      const duration = performance.now() - start;
      const labels = { method: req.method, status: res.statusCode };
      requests.add(1, labels);
      latency.record(duration / 1000, labels);
      if (req.method !== "GET" || res.statusCode >= 400)
        console.log(
          JSON.stringify({
            id,
            service: "campusflow",
            ...labels,
            durationMs: Math.round(duration),
          }),
        );
    });
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (!req.is("application/json") ||
        req.headers.origin !== origin ||
        req.headers["x-campus"] !== "1")
    )
      return res.status(403).json({ message: "Check your CampusFlow origin." });
  }
  next();
});
app.useStaticAssets(env.CAMPUS_PUBLIC);
app.useGlobalFilters({
  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let code = 500,
      message = "Request failed. Retry in a moment.";
    if (err instanceof HttpException) {
      code = err.getStatus();
      message = err.message;
    } else if (err instanceof ZodError) {
      code = 400;
      message = "Check your form fields.";
    } else if (err && typeof err === "object" && "code" in err) {
      if (err.code === "P2002") {
        code = 409;
        message = "That entry already exists.";
      }
      if (err.code === "P2025") {
        code = 404;
        message = "Item not found.";
      }
    }
    if (code === 500)
      console.error(
        JSON.stringify({
          service: "campusflow",
          id: res.getHeader("X-Request-ID"),
          type: err instanceof Error ? err.name : "unknown",
        }),
      );
    res.status(code).json({ message });
  },
});
const io = new Server(app.getHttpServer(), {
  serveClient: false,
  transports: ["websocket"],
  allowRequest: (req, done) => done(null, req.headers.origin === origin),
  maxHttpBufferSize: 4096,
});
db.io = io;
io.use(async (socket, next) => {
  try {
    const account = await db.accountFor(socket.request as Request, false);
    socket.data.room = account.staffOf
      ? "staff:" + account.staffOf
      : "student:" + account.id;
    next();
  } catch {
    next(new Error("Sign in again."));
  }
});
io.on("connection", (socket) => {
  void socket.join(socket.data.room);
  socket.onAny(() => socket.disconnect(true));
});
await db.listenForChanges();
await app.listen(env.CAMPUS_PORT, env.CAMPUS_BIND);
console.log("CampusFlow listening at " + origin);
