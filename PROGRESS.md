# Current checkpoint

The Windows Docker Lite build passed phases 2–6. Phase 7 passed with a separate CampusFlow database and Mailpit. The new Next storefront and Nest service support student registration, staff menu changes, live queue tickets and payment at pickup. Chrome verified pickup across two sessions, completed order history after reload and responsive layouts. Concurrent checkout, access denial, ticket uniqueness and metric checks passed on a fresh PostgreSQL database.

- Installed Docker Desktop 4.103.0 for this account with WSL 2. Docker CLI and engine 29.10.2 and Compose 5.8.1 run PostgreSQL, Redis and Mailpit. pnpm dev now selects Lite. pnpm dev:windows keeps the original independent native database and file mail available.
- Migrated pulseops_control through 0001_control and 0002_utc in Docker. The one-time read-only import copied one unverified account, no existing organizations or projects, and no sessions or tokens. Verified equality before and after a container restart. The original database remains separate. Never repeat the import against an occupied target.
- Added scripts/import-windows.mjs, scripts/test-mail.mjs, scripts/test-recovery.mjs, API and browser live modules, team.tsx and draft.tsx. Updated identity, membership and environment logic, shared startup scripts, UI, integration tests, accessibility coverage and documentation.
- Installed Socket.IO 4.8.4 and axe-core Playwright 4.14.1 in the workspace. Retained Node 24.16.0, pnpm 12.18.0, Next 16.5.3, React 19.3.1, Nest 12.7.6, Prisma 7.10.1, TypeScript 5.9.3, Turbo 2.11.17, Jest 30.5.2 and Playwright 1.66.1.
- Passed production builds, lint, type checks, five policy cases, Docker integration, three browser scenarios and the Redis interruption drill. See TEST_REPORT.md and KNOWN_ISSUES.md.

## Standard and deployment checks

Phase 8 passed. Standard starts the non-root production control API and web, migration jobs, RabbitMQ and a restricted worker alongside the independent CampusFlow stack. Port 3300 shares the Lite control database and Redis. Port 3200 serves CampusFlow. Restarts preserved the workload menu and session. The control proxy recovered after restarting just the three application services.

Phase 9 passed the local orchestration gate. The project screen shows CampusFlow template requests and history. Environment exclusivity, duplicate writes, cancellation, lost-consumer redelivery, bounded retries, expiration and dead letters were tested in isolated fixtures. The worker stops at AWAITING_APPROVAL after checking the template identity and environment. There is no release executor in the API.

## Kubernetes and GitOps

Phase 10 passed on pulseops-local. A single dedicated Kind v0.31.0 node runs Kubernetes 1.35.0. The kubeconfig, credentials and tool binaries stay under .local. The workload uses the immutable Docker image manifest digest loaded into the node. A separate PostgreSQL claim and migration job, Mailpit, Traefik ingress, Metrics Server, HPA and restricted agent are operational. Browser checkout and pickup passed on 3210. Mailpit listens on 8036. The application now relays menu and order invalidations through PostgreSQL for multiple replicas.

Phase 11 local verification passed. Argo CD Core applies an approved commit in the separate local release repository. Two revisions reached Synced and Healthy. Reusing the approval was denied. Self-healing restored the test annotation. CI and manual release-candidate workflows were added without dispatch. External signing, publishing and promotion are unverified. Operator approval remains separate from the Standard template queue.

## Local delivery

Phases 12–15 now include Full startup, the live [operations desk](http://127.0.0.1:3400), SLO checks, request correlation in Loki and Tempo, isolated release drills, a persistent incident journal and offline, rule-based evidence review. The approved local revision `1244fc2bcaefb25e7b3c7a53d15c9d398f9bb0a2` is independent of the workspace Git history. A four-stage healthy rehearsal passed. A fault at the first stage triggered Alertmanager and verified recovery. This tests a disposable copy of the approved build. Production traffic routing and automated Git rollback are outside this release.

Phases 16–18 include local restore and k6 checks, validated cloud templates, a Windows launcher, a short guide and the QA matrix. The original database and credentials remain separate. See [tests](TEST_REPORT.md), [remaining work](TASKS.md) and [operations](docs/OPERATIONS.md).
