# Local operator notes

Run commands in the project root. The [quick guide](../QUICKSTART.md) describes both sign-ins. Reserve ports 3210, 3300, 3310, 3400, 4300, 8025 and 8036. The separate Compose copy on 3200 has its own database, passwords and inbox on 8026.

## Starting and troubleshooting

`pnpm run full` checks the local engine and saved cluster identity, starts missing components, probes pod isolation and forwards the dashboards. Its first run bootstraps the chart and restricted Argo CD Core. Review the [first revision](KUBERNETES.md) separately. Running the launcher never approves a new candidate. Reuse the original installation folder when the local cluster exists.

Ctrl+C stops the forwards owned by the launcher. The containers and volumes remain. If only a dashboard is missing, run `pnpm desk` or `pnpm dashboard` in its own terminal. If a release loses a forward, restart that command. Rebuild changed services with `pnpm standard:up` for Compose, `node scripts/operations.mjs --build` for the desk or the GitOps procedure for CampusFlow. Reapply `node scripts/signals.mjs` and `node scripts/monitoring.mjs` after editing telemetry configuration.

If the policy check fails, pause testing. Inspect the kindnet logs in the dedicated context. The connectivity test expects mail to open while the database and app reject an unrelated pod. A running controller pod alone does not establish isolation. Fix the controller and rerun `pnpm test:cluster` before using the stack. For a lost identity or credentials, recover the original files and volume together. Never adopt an unknown cluster or initialize over its data.

## Verify the workflow

| Command | Evidence |
| --- | --- |
| `pnpm run verify` and `pnpm test:chart` | Build, types, policies and Helm constraints |
| `pnpm test:deploy` and `pnpm test:e2e:lite` | Disposable worker and browser fixtures |
| `pnpm test:campus` | Isolated order concurrency and realtime checks |
| `pnpm test:cluster` then `pnpm test:monitoring` | Real QA order, pickup and 12 Grafana panels. Wait 15 seconds between tests |
| `pnpm test:signals` | Request ID and trace match without query text |
| `pnpm drill` then `pnpm drill:fault` and `pnpm test:operations` | Reviewed image, controlled failure, alert delivery and evidence in Chrome |
| `pnpm test:load` | Two k6 clients, 15 seconds of local menu reads |
| `pnpm test:restore` | Three PostgreSQL snapshots restored in a private temporary container |

The drill routes 5, 25, 50 and 100 of each 100 test requests to a short-lived copy of the approved image. An unhealthy baseline or incomplete evidence blocks the run. Errors, slow responses, restarts and readiness affect the risk score. A failed candidate loses all test traffic. Verify the stable endpoint and investigate unresolved alerts before another attempt. If verification fails, leave the incident open and inspect the database, ingress and pod events. No automated action changes live revisions.

The restore test keeps dumps in memory, compares selected table counts before and after and discards its isolated target. It creates no durable backup. Use it with idle local databases under 64 MiB per archive. Preserve separate encrypted backups of PostgreSQL, the journal volume and the local release repository before changing or deleting the node. Scheduled backups and point-in-time recovery remain outstanding.
