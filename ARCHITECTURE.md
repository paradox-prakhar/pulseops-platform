# System boundaries

## Local Kubernetes and delivery

The dedicated Kind cluster has a pinned node image and separate kubeconfig. Traefik runs in an isolated ingress namespace and forwards loopback requests to CampusFlow on 3210. A network policy restricts PostgreSQL clients to the app and migration hook. The workload has no service account token. Database notifications relay menu and ticket invalidations across application processes. No order body is sent over Socket.IO.

Helm bootstraps the workload. Argo CD Core subsequently manages only the approved Deployment revision. A local operator approves a digest-bound rendered manifest once. The resulting immutable approval record pins a Git revision and bundle checksum. An isolated read-only Git daemon serves that bundle to Argo CD. Autoscaling owns replicas. The authenticated agent reports health and events and can restore one replica only after an opted-in deployment reaches zero. The control API holds no cluster credentials.

Prometheus discovers pod IPs through the headless campus-metrics Service. Network policy only admits the monitoring scraper for the metrics port. The Grafana viewer is available through a local port forward. See [operations](docs/KUBERNETES.md).

The Next.js app reaches the modular NestJS control API over a same-origin proxy. The API owns identity, permissions, organization-scoped projects and audit records. PostgreSQL is authoritative. Lite adds Redis and Mailpit. A separate development profile can use a local PostgreSQL process with database sessions and local mail capture.

The control API writes a request, audit event, first transition and transactional outbox entry in PostgreSQL. A partial unique index reserves one active request per environment. A separate Node worker publishes persistent versioned RabbitMQ messages with confirms. It checks the stored attempt and processed event inside row locks before committing a transition. Publication can repeat after failure. Interrupted validation resumes on redelivery. Backoff is one and two seconds, followed by a dead-letter event after the third rejection. Active reservations expire after 30 minutes. Worker grants cover only delivery tables. The control API and worker have no Docker socket or cluster access.

CampusFlow runs from a separate Compose project, network, credentials, Mailpit and PostgreSQL instance. Nest serves the exported Next storefront. Student and staff accounts use CampusFlow sessions. Checkout locks the student and menu rows, verifies the client price and availability, then allocates a per-canteen daily ticket and stores item snapshots. The order status update and history insertion commit together. OpenTelemetry supplies counters, duration histograms and a queue gauge.

## Current local runtime

Full combines Standard with the dedicated Kind development cluster. Prometheus evaluates scrape availability, a 99.5% HTTP availability objective and 500 ms p95 latency. The latter two use a five-minute window with a 20-request minimum. Bounded OTLP/HTTP exports send allow-listed CampusFlow logs and spans through Alloy to Loki and Tempo. Grafana queries all three data sources. Metrics, logs and traces are temporary.

Alertmanager authenticates to a FastAPI receiver in the monitoring namespace. A node-local SQLite volume stores event sequences and stage results. The browser reads the journal and aggregated metrics. Writes require the operator token. The deterministic incident report cites stored events. It cannot deploy or change a workload. A separate CLI tests an immutable development image in a temporary Job, samples controlled traffic and verifies stable responses before recording recovery.

Lite runs Next and Nest on the host with PostgreSQL, Redis and Mailpit in Docker. Standard uses the same data services with containerized web and API on loopback ports 3300 and 4300. The optional native profile keeps its own storage. Membership changes lock the organization before checking the final-owner invariant. Role changes invalidate the affected account's sessions.

Socket.IO checks browser origin, session validity and membership on connection and again before sending a change notification. The browser refetches authoritative REST data after every invalidation and reconnect. Project polling handles periods without a live channel. The subscription never sends project or member details.
