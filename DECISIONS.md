# Decisions

Use a dedicated Kind node and separate kubeconfig, cluster credentials and database. Import Linux AMD64 layers explicitly for Docker Desktop's containerd image store. PostgreSQL LISTEN and NOTIFY relay invalidations between CampusFlow replicas. Polling refreshes data after a disconnected listener. Only committed changes notify clients.

Helm owns bootstrap. Argo CD manages subsequent changes to the named development Deployment from a local, read-only Git service. Keep operator approvals digest-bound and separate from Standard validation. Reserve replica counts for HPA. The agent has a single guarded scale recovery operation and reads deployment status and events.

Use Asia/Kolkata for the seeded canteens' operating day and integer paise for INR prices. Accept payment at pickup. Serve the CampusFlow static build from its own API to keep browser requests same-origin. Use separate database roles for migration and runtime.

Keep Standard on ports 3300 and 4300 so Lite development can stay running. The worker processes the fixed local CampusFlow template only. Requests wait for approval after validation and time out after 30 minutes. A real cluster agent and release approvals are separate gates.

Use Node 24, pnpm 12, TypeScript 5.9, Next 16 and Nest 12. Keep the Prisma CLI, PostgreSQL adapter and client on the same 7.10 release. Use a private PostgreSQL 18 instance on a nonstandard port for Windows development without Docker. Avoid installing system services or changing virtualization settings. Keep Docker Compose as the cross-platform Lite path.

## Docker migration

Use Docker Lite by default after the user-approved switch. Keep the original native cluster separate. The one-time transfer copied identity and workspace records only, excluding sessions, invitations and email codes. It refuses a nonempty destination. Redis is a required dependency in Lite and loss of Redis causes a failed readiness probe.

Use Socket.IO invalidations plus query refresh for the current control-plane resources. Durable deployment progress will require ordered persisted events in later phases.
