# PulseOps implementation plan

## First usable release

Follow the dependency order in the supplied v2 brief, §33. The first local journey starts with email verification and ends with a verified recovery of a real CampusFlow workload. The first development checkpoint is smaller. A new user can start both apps, check readiness, register, verify, sign in, create an organization and persist a project. No cloud account or example telemetry is needed.

Windows 11 x64 inspection found an empty working directory, 20 logical processors, 15.7 GiB RAM (4.5 GiB free), about 152 GiB free disk, Node 24.16, pnpm 12.18, Git, Python and uv. Start with Lite. Docker and the cluster tools were absent. Preserve existing system settings. Provide Compose for Lite and a loopback-only development alternative when Docker is unavailable. Record separate evidence for each.

## Ordered backlog and acceptance gates

| Phase | Deliverable                                                                              | Evidence required before closing                                                        |
| ----- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 0     | Inventory, version decisions, project memory, bootstrap and doctor                       | Tool, resource and port diagnostics include actionable missing prerequisites            |
| 1     | pnpm, Turbo, shared strict TypeScript, Next App Router and Nest health                   | Install with lockfile, typecheck, lint, build, launch both and probe HTTP               |
| 2     | Validated environment, private credentials, Compose Lite, Prisma migrations              | Start PostgreSQL, Redis and Mailpit, migrate twice and verify data after restart        |
| 3     | Argon2id, email verification and reset, session lifecycle, rate limits and origin checks | Browser round trip with mail, invalid tokens, expiry and revocation tests               |
| 4     | Organizations, invitations, role permissions and audit                                   | Test all roles and cross-tenant denial against real records                             |
| 5     | Editorial landing, public docs, onboarding, workspace navigation and preferences         | Inspect keyboard, reduced motion, contrast and layouts from 360 through 1920 px         |
| 6     | Project and environment lifecycle, history, live updates                                 | Tenant-scoped CRUD persists, duplicate operations and event reconnects tested           |
| 7     | Separate CampusFlow database, student checkout, staff queue and pickup                   | Concurrent idempotent orders, server prices, valid transitions and unique daily tickets |
| 8     | Non-root images, Standard Compose and isolation                                          | Fresh start, health checks, restart and persistence                                     |
| 9     | DeployShield worker, outbox, RabbitMQ, locks, cancellation and retry                     | Duplicate requests, concurrent releases, worker loss and dead letters tested            |
| 10    | Dedicated pulseops-local Kind cluster, Helm and restricted agent                         | Verify context, quotas, probes and authorized local CampusFlow release                  |
| 11    | CI, isolated builds, immutable artifacts, Argo CD and approvals                          | Verify local reconciliation, replay protection and document external dependencies       |
| 12    | Full profile, OpenTelemetry, Prometheus, Grafana, logs, traces and SLOs                  | Generate real traffic and correlate requests with observations                          |
| 13    | Deterministic release risk, canary stages and rollback                                   | Block insufficient evidence, abort faulty release, reconcile desired state              |
| 14    | Incident timeline, alerts, bounded recovery and notifications                            | Trigger isolated fault, record evidence and verify health or escalate                   |
| 15    | Read-only FastAPI analysis with rules first and optional adapters                        | Redacted evidence references and offline fallback validated                             |
| 16    | Scans, isolated restore drills, k6 and resilience checks                                 | Record measured results against targets including RPO and RTO                           |
| 17    | Terraform and Ansible for optional AWS deployment                                        | Validate and scan without provisioning                                                  |
| 18    | Fresh installation, full workflow, restart checks and handoff                            | Final QA matrix with actual evidence, limitations and runbooks                          |

## Execution rules

Work through gates in order. When an external dependency is missing, keep its gate open, implement independently testable work and identify the exact outstanding check. Use PROGRESS.md for the current checkpoint and TASKS.md for the next actions. Update TEST_REPORT.md with executed commands. Keep secrets local, avoid unrelated system changes and leave remote publishing and paid provisioning disabled.
