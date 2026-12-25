# PulseOps repository guide

Read PROJECT_REQUIREMENTS.md, IMPLEMENTATION_PLAN.md, PROGRESS.md, TASKS.md, ARCHITECTURE.md and KNOWN_ISSUES.md before resuming. Preserve user work and record evidence after each phase.

Keep apps/web on Next App Router, Geist, Tailwind and Lucide. Use the editorial tokens in §09, one accent, keyboard controls, responsive layouts and reduced motion. Use strict TypeScript, PascalCase components and types, camelCase functions, kebab-case filenames and small injected Nest services. Validate inputs at the boundary. Use PostgreSQL through Prisma and Redis for Lite sessions. Pin dependencies with pnpm and orchestrate builds with Turbo.

Keep secrets out of web bundles, logs and Git. Authorize each tenant and resource server-side. Control code must never execute deployment commands. Only a restricted agent may manage approved workloads. Keep CampusFlow credentials and data separate. Never change unknown clusters or provision paid infrastructure.

Run pnpm run doctor, pnpm run setup, pnpm dev and pnpm verify from the root. Run integration and browser tests for changed flows. Include negative authorization cases. Record unavailable tests explicitly. Do not simulate service health or releases.
