import "dotenv/config";
import { defineConfig } from "prisma/config";
export default defineConfig({
  schema: "packages/database/schema.prisma",
  migrations: { path: "packages/database/migrations" },
  datasource: {
    url:
      process.env.DATABASE_URL ||
      "postgresql://pulseops:" +
        process.env.POSTGRES_PASSWORD +
        "@127.0.0.1:" +
        (process.platform === "win32" ? 55433 : 55432) +
        "/pulseops_control",
  },
});
