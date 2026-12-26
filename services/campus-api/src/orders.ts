import { menuRead } from "./telemetry.js";
import {
  Controller,
  Post,
  Patch,
  Get,
  Param,
  Req,
  Body,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { type OrderStatus, Prisma } from "./generated/client.js";
import {
  Campus,
  currentDay,
  placed,
  failed,
  completed,
  prep,
  wait,
} from "./runtime.js";
const menuItem = z.strictObject({
  name: z.string().trim().min(2).max(65),
  description: z.string().trim().max(160),
  category: z.enum(["Meals", "Snacks", "Drinks"]),
  price: z.number().int().min(100).max(1000000),
  available: z.boolean(),
});
const checkout = z.strictObject({
  requestId: z.uuid(),
  canteenId: z.uuid(),
  items: z
    .array(
      z.strictObject({
        id: z.uuid(),
        quantity: z.number().int().min(1).max(20),
        expectedPrice: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(25),
});
const transitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY"],
  READY: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};
const include = {
  items: true,
  history: { orderBy: { createdAt: "asc" as const } },
  canteen: { select: { name: true } },
};
const active: OrderStatus[] = ["PENDING", "ACCEPTED", "PREPARING", "READY"];
const conflict = () =>
  new ConflictException("The order changed. Refresh and try again.");
@Controller("api")
export class Orders {
  constructor(private db: Campus) {}
  @Get("canteens") menu() {
    return menuRead(() =>
      this.db.canteen.findMany({
        orderBy: { name: "desc" },
        include: { items: { orderBy: { name: "asc" } } },
      }),
    );
  }
  @Post("menu") async addMenu(@Req() req: Request, @Body() body: unknown) {
    const canteenId = await this.db.staff(req);
    const data = menuItem.parse(body);
    const item = await this.db.menuItem.create({
      data: { ...data, canteenId, art: "house" },
    });
    this.db.changed();
    return item;
  }
  @Patch("menu/:id") async updateMenu(
    @Req() req: Request,
    @Param("id") raw: string,
    @Body() body: unknown,
  ) {
    const canteenId = await this.db.staff(req);
    const data = menuItem.partial().parse(body);
    const item = await this.db.menuItem.update({
      where: { id: z.uuid().parse(raw), canteenId },
      data,
    });
    this.db.changed();
    return item;
  }
  @Post("orders") async order(@Req() req: Request, @Body() body: unknown) {
    const user = await this.db.accountFor(req);
    if (user.staffOf)
      throw new ForbiddenException("Use a student account to order.");
    const { requestId, canteenId, items } = checkout.parse(body);
    items.sort((a, b) => a.id.localeCompare(b.id));
    if (new Set(items.map((i) => i.id)).size !== items.length)
      throw new BadRequestException("Combine duplicate items.");
    const cart = JSON.stringify({ canteenId, items });
    const accountId = user.id;
    const result = await this.db
      .$transaction(
        async (tx) => {
          // Concurrent retries by this student serialize before checking the request key.
          await tx.$queryRaw`SELECT id FROM "Account" WHERE id=${accountId}::uuid FOR UPDATE`;
          const prior = await tx.order.findUnique({
            where: { accountId_requestId: { accountId, requestId } },
            include,
          });
          if (prior) {
            if (prior.cart !== cart)
              throw new ConflictException(
                "Order key already used with a different cart.",
              );
            return { order: prior, replayed: true };
          }
          const rows = await tx.$queryRaw<
            { id: string; name: string; price: number; available: boolean }[]
          >`SELECT id,name,price,available FROM "MenuItem" WHERE "canteenId"=${canteenId}::uuid AND id IN (${Prisma.join(items.map((i) => Prisma.sql`${i.id}::uuid`))}) ORDER BY id FOR SHARE`;
          const lines = items.map((item) => {
            const row = rows.find((r) => r.id === item.id);
            if (!row?.available || row.price !== item.expectedPrice)
              throw new ConflictException(
                "Menu changed. Review prices and availability before ordering.",
              );
            return {
              itemId: row.id,
              name: row.name,
              price: row.price,
              quantity: item.quantity,
            };
          });
          const day = currentDay();
          const [counter] = await tx.$queryRaw<
            { value: number }[]
          >`INSERT INTO "TicketCounter" ("canteenId",day,value) VALUES (${canteenId}::uuid,${day},1) ON CONFLICT ("canteenId",day) DO UPDATE SET value="TicketCounter".value+1 RETURNING value`;
          const order = await tx.order.create({
            data: {
              accountId,
              requestId,
              cart,
              canteenId,
              day,
              ticket: counter.value,
              total: lines.reduce(
                (total, line) => total + line.price * line.quantity,
                0,
              ),
              items: { create: lines },
              history: { create: { actorId: accountId, status: "PENDING" } },
            },
            include,
          });
          return { order, replayed: false };
        },
        { timeout: 10000, maxWait: 10000 },
      )
      .catch(async (err: unknown) => {
        failed.add(1);
        await this.db.failedCheckout
          .create({ data: { canteenId } })
          .catch(() => undefined);
        throw err;
      });
    if (!result.replayed) {
      placed.add(1, { canteen: canteenId });
      this.db.changed(canteenId, accountId);
    }
    return result.order;
  }
  @Get("orders") async list(@Req() req: Request) {
    const u = await this.db.accountFor(req, false);
    return this.db.order.findMany({
      where: u.staffOf
        ? {
            canteenId: u.staffOf,
            OR: [{ day: currentDay() }, { status: { in: active } }],
          }
        : { accountId: u.id },
      include,
      orderBy: { createdAt: "desc" },
    });
  }
  @Patch("orders/:id") async transition(
    @Req() req: Request,
    @Param("id") raw: string,
    @Body() body: unknown,
  ) {
    const user = await this.db.accountFor(req);
    const id = z.uuid().parse(raw);
    const { status } = z
      .strictObject({
        status: z.enum([
          "ACCEPTED",
          "PREPARING",
          "READY",
          "COMPLETED",
          "CANCELLED",
        ]),
      })
      .parse(body);
    const order = await this.db.$transaction(async (tx) => {
      const before = await tx.order.findFirst({
        where: {
          id,
          ...(user.staffOf
            ? { canteenId: user.staffOf }
            : { accountId: user.id }),
        },
      });
      if (!before) throw new NotFoundException("Order unavailable.");
      if (
        !user.staffOf &&
        (status !== "CANCELLED" || before.status !== "PENDING")
      )
        throw new ForbiddenException(
          "Students can cancel pending orders only.",
        );
      if (!transitions[before.status].includes(status)) throw conflict();
      if (
        !(
          await tx.order.updateMany({
            where: { id, status: before.status },
            data: { status },
          })
        ).count
      )
        throw conflict();
      await tx.orderEvent.create({
        data: { orderId: id, status, actorId: user.id },
      });
      return tx.order.findUniqueOrThrow({ where: { id }, include });
    });
    if (status === "COMPLETED") completed.add(1, { canteen: order.canteenId });
    if (status === "READY") {
      const started = order.history.find((h) => h.status === "PREPARING");
      if (started)
        prep.record((Date.now() - started.createdAt.getTime()) / 1000);
      wait.record((Date.now() - order.createdAt.getTime()) / 1000);
    }
    this.db.changed(order.canteenId, order.accountId);
    return order;
  }
  @Get("stats") async stats(@Req() req: Request) {
    const canteenId = await this.db.staff(req),
      day = currentDay();
    const [orders, queue, failures, minute] = await Promise.all([
      this.db.order.findMany({
        where: { canteenId, day },
        include: { history: true },
      }),
      this.db.order.count({ where: { canteenId, status: { in: active } } }),
      this.db.failedCheckout.count({
        where: {
          canteenId,
          createdAt: { gte: new Date(day + "T00:00:00+05:30") },
        },
      }),
      this.db.order.count({
        where: { canteenId, createdAt: { gte: new Date(Date.now() - 60000) } },
      }),
    ]);
    const duration = (from: OrderStatus) => {
      const seconds = orders.flatMap((order) => {
        const start = order.history.find((e) => e.status === from),
          end = order.history.find((e) => e.status === "READY");
        return start && end
          ? [(end.createdAt.getTime() - start.createdAt.getTime()) / 1000]
          : [];
      });
      return seconds.length
        ? Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length)
        : null;
    };
    return {
      day,
      queue,
      failures,
      minute,
      completed: orders.filter((o) => o.status === "COMPLETED").length,
      prep: duration("PREPARING"),
      wait: duration("PENDING"),
    };
  }
}
