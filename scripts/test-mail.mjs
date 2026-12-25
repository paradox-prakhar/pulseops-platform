import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
export async function readMessage(email, action) {
  const marker = "/" + action + "#";
  if (process.env.PROFILE === "lite") {
    const get = async (route) => {
      const r = await fetch("http://127.0.0.1:8025/api/v1/" + route, {
        signal: AbortSignal.timeout(3500),
      });
      if (!r.ok) throw Error("Mailpit returned " + r.status);
      return r.json();
    };
    for (let i = 0; i < 15; i++) {
      const { messages } = await get("messages?limit=100");
      for (const m of messages.filter((m) =>
        m.To.some((recipient) => recipient.Address === email),
      )) {
        const body = (await get("message/" + m.ID)).Text;
        if (body.includes(marker)) return body.split(marker)[1].trim();
      }
      await delay(200);
    }
  } else {
    for (const f of readdirSync(process.env.MAIL_DIR).sort().reverse()) {
      const body = readFileSync(resolve(process.env.MAIL_DIR, f), "utf8");
      if (body.includes(email) && body.includes(marker))
        return body.split(marker)[1].trim();
    }
  }
  throw Error("Missing test message for " + action);
}
