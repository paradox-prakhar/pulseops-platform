import type { Server as HttpServer } from "node:http";
import type { Request } from "express";
import { Server } from "socket.io";
import { z } from "zod";
import { env, type Store } from "./store.js";

// Events contain only invalidations. Every data read still goes through the scoped REST API.
export function live(server: HttpServer, db: Store) {
  const io = new Server(server, {
    serveClient: false,
    transports: ["websocket"],
    maxHttpBufferSize: 4096,
    allowRequest: (req, done) =>
      done(null, req.headers.origin === env.WEB_ORIGIN),
  });
  async function authorize(req: Request, orgId: string) {
    const session = await db.authenticate(req, false);
    return !!(await db.membership.findUnique({
      where: { orgId_userId: { orgId, userId: session.userId } },
    }));
  }
  io.use(async (socket, next) => {
    try {
      const orgId = z.uuid().parse(socket.handshake.auth.orgId);
      if (await authorize(socket.request as Request, orgId)) {
        socket.data.orgId = orgId;
        return next();
      }
    } catch {
      /* Fail closed on missing or expired sessions. */
    }
    next(new Error("Access denied"));
  });
  io.on("connection", (socket) => {
    void socket.join(socket.data.orgId);
    socket.onAny(() => socket.disconnect(true));
  });
  return async function notify(orgId: string) {
    for (const socket of io.of("/").sockets.values()) {
      if (socket.data.orgId !== orgId) continue;
      if (await authorize(socket.request as Request, orgId).catch(() => false))
        socket.emit("workspace.changed");
      else socket.disconnect(true);
    }
  };
}
