import { defineConfig } from "prisma/config";
export default defineConfig({
  schema: "packages/campus-database/schema.prisma",
  migrations: { path: "packages/campus-database/migrations" },
  datasource: { url: process.env.CAMPUS_ADMIN_URL },
});
