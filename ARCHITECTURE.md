# System boundaries

The Next.js app reaches the modular NestJS control API over a same-origin proxy. The API owns identity, permissions, organization-scoped projects and audit records. PostgreSQL is authoritative. Lite adds Redis and Mailpit. A separate development profile can use a local PostgreSQL process with database sessions and local mail capture.

The deployment plane will consume authorized requests through RabbitMQ and a transactional outbox. DeployShield workers and a restricted cluster agent will apply approved releases. CampusFlow will own an independent database and user boundary. The observability plane will collect metrics, traces and logs and run bounded incident policies. See IMPLEMENTATION_PLAN.md for delivery status.

## Current local runtime

Docker Compose runs PostgreSQL, Redis and Mailpit. Next and Nest run on the host. The default dev launcher uses Docker Lite. The optional native profile keeps its own storage. Resource changes and audit entries share transactions. Membership changes lock the organization before checking the final-owner invariant. Role changes invalidate the affected account's sessions.

Socket.IO checks browser origin, session validity and membership on connection and again before sending a change notification. The browser refetches authoritative REST data after every invalidation and reconnect. Project polling handles periods without a live channel. The subscription never sends project or member details.
