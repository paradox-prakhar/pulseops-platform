# PulseOps · Local guide

PulseOps manages projects and checks proposed releases. CampusFlow is the working canteen application it monitors.

**Start here** — [Operations](http://127.0.0.1:3400) · [Projects](http://127.0.0.1:3300) · [CampusFlow](http://127.0.0.1:3210) · [Grafana](http://127.0.0.1:3310/d/campusflow/campusflow-order-operations)

On this PC, double-click **Start-PulseOps.cmd** in the original project folder to restart. Keep the launcher open for the dashboards. Use **127.0.0.1** throughout. For a new installation, install Node 24.11–24.x, pnpm 12.18, Git and Docker Desktop with Linux containers and kubectl on Windows x64. Start Docker and run the launcher from the extracted folder. The first run downloads dependencies and builds images. Keep the private `.env` and `.local` files with the installation. Never share them.

## Try one order

1. In CampusFlow, select **Sign in → Create student account**. Use a test address and follow the link in the [CampusFlow inbox](http://127.0.0.1:8036). Sign in again.
2. At **The Commons**, add a dish and place the order. Keep the ticket open.
3. In a private browser window, open CampusFlow and sign in with the Commons staff entry from `.local/kind-staff.txt`. Accept the ticket, start preparation, mark it ready and confirm pickup. The student sees each change live. Payment is at pickup.
4. Return to Operations. It refreshes every 15 seconds. A dash means no usable sample. Latency and availability need 20 requests in five minutes. Select a journal entry to read its evidence.

## How it works

- **Projects** uses its own login and [verification inbox](http://127.0.0.1:8025). Create an organization and project, choose an environment and request a check. A background worker validates the template and waits for approval. The separate [operator workflow](docs/KUBERNETES.md) releases a reviewed revision through Argo CD.
- **CampusFlow** checks prices and permissions on the server, saves tickets in a separate PostgreSQL database and sends live updates to students and staff.
- **Operations** reads metrics from Prometheus. Grafana brings together metrics, logs and traces. Alertmanager sends incidents to a persistent journal. A local rules engine explains the evidence and suggests checks.
- **Release drills** use only test requests. After the first GitOps approval, run `pnpm drill` or `pnpm drill:fault`. The fault drill stops the candidate, checks the stable app three times and records recovery. Customer traffic stays on the stable version.

This is a local development installation. Keep it private and use test data. The ZIP contains source only. [Recovery and tests](docs/OPERATIONS.md) · [Verification results](FINAL_QA_REPORT.md) · [Limitations](KNOWN_ISSUES.md)
