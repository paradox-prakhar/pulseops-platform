# Decisions

Use Node 24, pnpm 12, TypeScript 5.9, Next 16 and Nest 12. Keep the Prisma CLI, PostgreSQL adapter and client on the same 7.10 release. Use a private PostgreSQL 18 instance on a nonstandard port for Windows development without Docker. Avoid installing system services or changing virtualization settings. Keep Docker Compose as the cross-platform Lite path.
