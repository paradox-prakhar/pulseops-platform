# Decisions

Use Node 24, pnpm 12, TypeScript 5.9, Next 16 and Nest 12. Keep the Prisma CLI, PostgreSQL adapter and client on the same 7.10 release. Use a private PostgreSQL 18 instance on a nonstandard port for Windows development without Docker. Avoid installing system services or changing virtualization settings. Keep Docker Compose as the cross-platform Lite path.

## Docker migration

Use Docker Lite by default after the user-approved switch. Keep the original native cluster separate. The one-time transfer copied identity and workspace records only, excluding sessions, invitations and email codes. It refuses a nonempty destination. Redis is a required dependency in Lite and loss of Redis causes a failed readiness probe.

Use Socket.IO invalidations plus query refresh for the current control-plane resources. Durable deployment progress will require ordered persisted events in later phases.
