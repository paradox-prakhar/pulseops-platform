# System boundaries

The Next.js app reaches the modular NestJS control API over a same-origin proxy. The API owns identity, permissions, organization-scoped projects and audit records. PostgreSQL is authoritative. Lite adds Redis and Mailpit. A separate development profile can use a local PostgreSQL process with database sessions and local mail capture.

The deployment plane will consume authorized requests through RabbitMQ and a transactional outbox. DeployShield workers and a restricted cluster agent will apply approved releases. CampusFlow will own an independent database and user boundary. The observability plane will collect metrics, traces and logs and run bounded incident policies. See IMPLEMENTATION_PLAN.md for delivery status.
