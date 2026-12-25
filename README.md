# PulseOps

This first local build supports verified accounts, organizations, invitations, projects, environment records, audit history and live control-plane diagnostics. A project records configuration. It does not run an application yet.

[Implementation plan](IMPLEMENTATION_PLAN.md) · [Progress](PROGRESS.md) · [Tests](TEST_REPORT.md) · [Known limits](KNOWN_ISSUES.md)

## Run on Windows x64

Use Node 24.11 or later in the 24.x line and pnpm 12.18. Run from the pulseops directory. Use `pnpm run setup` explicitly because pnpm also ships its own setup command.

```powershell
pnpm run doctor
pnpm run setup
pnpm dev
```

Open [PulseOps](http://127.0.0.1:3000) using the numeric host. The first run creates a private PostgreSQL 18 cluster under `.local/postgres` on port 55433. Bootstrap generates local credentials only when `.env` is absent. Keep that file with your data. The launcher applies migrations and compiles Nest before serving Next in development mode. Restart the launcher for API changes. Stop with Ctrl+C. If only the Windows database remains running, use `pnpm db:stop`.

Use development-only accounts and passwords. This directory is under OneDrive on the original machine. Git ignores local secrets, mail and database files. Sync software has its own settings. Keep development data private and prefer a non-synced directory for long-lived databases.

## First workspace

1. [Register](http://127.0.0.1:3000/register) using a development address and a fresh password of 12–128 characters.
2. In `.local/mail`, open the newest text file addressed to you. Paste the full link including the fragment into the browser and confirm your registration password. No external mail is sent. The link expires after one hour.
3. Sign in and create an organization. Its creator is the owner. No default admin account or API key is needed.
4. Choose **New project**, enter a name and select the initial environment. Open a project to edit it or add another environment. Use **Ctrl+K** or **Cmd+K** to find a project.
5. Invite a second account from **Team**. Sign in with that address before opening the invitation link. Owners and admins can inspect **Audit log**. **Sessions** lets you revoke a different session or sign out everywhere.
6. [Live diagnostics](http://127.0.0.1:3000/demo) measure round trip, query time, API memory and uptime every 15 seconds. The landing page terrain is an illustration. Its labels are real measurements.

## Docker Lite

Requires Docker Compose v2 on a running local engine. Run `pnpm run setup` then `pnpm dev:lite`. On Linux use `bash scripts/setup.sh` and `pnpm dev:lite`. This starts PostgreSQL on 55432, Redis on 56379 and [Mailpit](http://127.0.0.1:8025) with SMTP on 1025. The two apps run on the host. Windows native and Compose use separate databases. Use `pnpm infra:logs` for diagnostics and `pnpm infra:down` to stop containers and keep named volumes. This profile still needs runtime validation.

## Verify

Use `pnpm run verify` for Prisma generation, lint, strict types, Jest and production builds. With the app servers stopped, run `pnpm test:integration` and `pnpm test:e2e` on Windows x64 after building. Both create disposable test databases, leaving the development database intact. Browser tests use installed Chrome. Test mail and screenshots live under `.local`. No production credentials are needed.

See [configuration](docs/ENVIRONMENT_VARIABLES.md), [API](docs/API.md), [security](SECURITY.md) and [architecture](ARCHITECTURE.md). The complete long-term backlog is in [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md).
