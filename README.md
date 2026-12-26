# PulseOps

**[Start here · local guide](QUICKSTART.md)** · [Open Operations](http://127.0.0.1:3400) · [Runbook](docs/OPERATIONS.md)

On Windows, run `Start-PulseOps.cmd` or `pnpm run full` for the control workspace, the monitored Kubernetes app, Grafana and the incident journal. Keep the window open while using the dashboards. The local environment uses test data. See [optional infrastructure](docs/CLOUD.md) for the separate cloud templates.

PulseOps manages organizations, projects, environments and local deployment requests. [CampusFlow](docs/CAMPUSFLOW.md) runs independently and supports student ordering through staff pickup.

[Implementation plan](IMPLEMENTATION_PLAN.md) · [Progress](PROGRESS.md) · [Tests](TEST_REPORT.md) · [Known limits](KNOWN_ISSUES.md)

## Kubernetes, GitOps and monitoring

See the [local cluster guide](docs/KUBERNETES.md) for checked prerequisites, bootstrap and the operator workflow. On this machine, the dedicated pulseops-local cluster serves [CampusFlow](http://127.0.0.1:3210) and [cluster Mailpit](http://127.0.0.1:8036). Use `.local/kind-staff.txt` for the cluster staff accounts. `pnpm cluster:status` reads the restricted agent. `pnpm dashboard` forwards the [Grafana dashboard](http://127.0.0.1:3310/d/campusflow/campusflow-order-operations) to loopback. Argo CD tracks an approved local Git commit. The Standard template queue remains independent of this operator approval.

## Run CampusFlow or Standard

With Docker Desktop running, use `pnpm run setup` then `pnpm campus:container` for [CampusFlow](http://127.0.0.1:3200) alone. Student verification goes to [Campus Mailpit](http://127.0.0.1:8026). Staff logins are in `.local/campus-staff.txt`. See the [order and pickup walkthrough](docs/CAMPUSFLOW.md).

Use `pnpm standard:up` to build and start both applications with Redis, PostgreSQL, Mailpit, RabbitMQ and the worker. Open [PulseOps Standard](http://127.0.0.1:3300). The Standard control plane uses the same data and sessions as Docker Lite. Its API listens on 4300. The independent CampusFlow data stays on its own network. On a project page, queue a CampusFlow check for an environment, inspect its history, cancel an active request or retry a failed check. The worker stops at AWAITING_APPROVAL. Cluster release and approval controls remain pending.

Use `pnpm standard:stop` to stop the added services and CampusFlow, retaining volumes and the shared Lite data services. Keep `.env`, `.local/worker.env` and `.local/campus.env`. Run `pnpm test:deploy` with Standard running to test recovery in disposable queues and a temporary control database. The local broker listens on 55672.

## Run Docker Lite

Start Docker Desktop with the Linux engine. Use Node 24.11 or later in the 24.x line and pnpm 12.18. Run from the pulseops directory. Use `pnpm run setup` explicitly because pnpm also ships its own setup command.

```powershell
pnpm run doctor
pnpm run setup
pnpm dev
```

Open [PulseOps](http://127.0.0.1:3000) using the numeric host. The default is now Docker Lite. PostgreSQL, Redis and Mailpit run in Compose. Bootstrap generates local credentials only when `.env` is absent. Keep that file with your data. The launcher applies migrations and compiles Nest before serving Next in development mode. Restart the launcher for API changes. Stop with Ctrl+C. Use `pnpm infra:down` to stop the containers while retaining database and Redis volumes.

Use development-only accounts and passwords. This directory is under OneDrive on the original machine. Git ignores local secrets, mail and database files. Sync software has its own settings. Keep development data private and prefer a non-synced directory for long-lived databases.

## First workspace

1. [Register](http://127.0.0.1:3000/register) using a development address and a fresh password of 12–128 characters.
2. Open [Mailpit](http://127.0.0.1:8025), select the newest message addressed to you, and follow the full link including the fragment. Confirm your registration password. If you migrated an unverified account, [request a fresh verification link](http://127.0.0.1:3000/resend-verification). No external mail is sent. The link expires after one hour.
3. Sign in and create an organization. Its creator is the owner. No default admin account or API key is needed.
4. Choose **New project**, enter a name and select the initial environment. Open a project to edit it or add or rename an environment. Setup drafts are saved in this browser. Use **Ctrl+K** or **Cmd+K** to find a project.
5. Invite a second account from **Team**. Sign in with that address before opening the invitation link. Revoke pending invitations from **Team**. Changing a role signs that member out. If prompted, confirm your password and repeat the action. Owners and admins can inspect **Audit log**. **Sessions** lets you revoke a different session or sign out everywhere.
6. [Live diagnostics](http://127.0.0.1:3000/demo) measure round trip, query time, API memory and uptime every 15 seconds. The landing page terrain is an illustration. Its labels are real measurements.

## Runtime profiles

Use a running local Docker engine with the Compose plugin. Run `pnpm run setup` then `pnpm dev:lite`. On Linux use `bash scripts/setup.sh` and `pnpm dev:lite`. This starts PostgreSQL on 55432, Redis on 56379 and [Mailpit](http://127.0.0.1:8025) with SMTP on 1025. The two apps run on the host. Windows native and Compose use separate databases. Use `pnpm infra:logs` for diagnostics and `pnpm infra:down` to stop containers and keep named volumes. The optional Windows x64 fallback runs with `pnpm dev:windows`. It uses `.local/postgres` on port 55433 and `.local/mail`. Stop its database with `pnpm db:stop`. The one-time local import does not synchronize databases. The original data stays in the native profile. Do not re-import into an active workspace.

## Verify

Use `pnpm run verify` for Prisma generation, lint, strict types, Jest and production builds. With the app servers stopped and the containers healthy, run `pnpm test:lite` and `pnpm test:e2e:lite`. The separate `node scripts/test-recovery.mjs` check briefly stops this project’s Redis and restarts it. Run it only when no other local testing is active. For native regression checks run `pnpm test:integration` and `pnpm test:e2e` on Windows x64 after building. Both create disposable test databases, leaving the development database intact. Browser tests use installed Chrome. Docker test mail goes to Mailpit. Generated screenshots and native mail stay under `.local`. No production credentials are needed.

See [configuration](docs/ENVIRONMENT_VARIABLES.md), [API](docs/API.md), [security](SECURITY.md) and [architecture](ARCHITECTURE.md). The complete long-term backlog is in [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md).
