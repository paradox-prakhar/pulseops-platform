Gaps in the previous architecture
A. Architecture and infrastructure gaps
Gap	Problem	Recommended solution
Excessive microservices	Difficult development and debugging	Start with a modular monolith and independent workers
Missing control plane separation	Application failure could affect monitoring	Separate control plane and application workloads
No deployment agent	Dashboard cannot safely manage infrastructure	Introduce a restricted cluster agent
Missing service discovery	Services may depend on hardcoded URLs	Use Docker DNS and Kubernetes Services
No asynchronous job management	Long deployments could block API requests	RabbitMQ and background workers
No failed job handling	Failed deployments could remain stuck	Retry policies and dead-letter queues
Missing concurrency control	Multiple deployments may conflict	Environment-level deployment locks
No resource quotas	One application could exhaust resources	CPU, memory and replica limits
No infrastructure state management	Terraform configurations may conflict	Remote state and locking
No disaster recovery verification	Backups may be unusable	Automated backup and restore testing
Missing environment isolation	Development credentials could reach production	Separate configurations and namespaces
No dependency fallback	Failure of one service could cascade	Timeouts, circuit breakers and graceful degradation
B. Authentication and security gaps
Gap	Required improvement
Basic role-based authorization	Add resource-level permissions
Missing organization isolation	Enforce tenant-scoped database access
Missing API token management	Scoped, expiring and revocable tokens
Missing account recovery controls	Verified, single-use recovery tokens
Missing secret encryption	Encrypted credential storage
Missing session management UI	Active devices and remote logout
Missing invitation system	Expiring organization invitations
Missing webhook verification	Signature validation and replay protection
Missing deployment approvals	Environment-specific approval policies
Missing audit integrity	Append-only application audit events
Missing privileged operation protection	Require recent authentication for sensitive actions
C. CI/CD and deployment gaps
Gap	Required improvement
No build isolation	Disposable isolated build runners
No immutable artifact tracking	Container image digest tracking
No deployment cancellation	Controlled cancellation workflow
No deployment locking	One active release per environment
No database migration strategy	Backward-compatible migrations
No artifact retention policy	Configurable retention and cleanup
No deployment comparison	Compare commits, metrics and configurations
No preview environments	Temporary environments for pull requests
No release reconciliation	Synchronize rollback with GitOps state
No deployment verification	Post-deployment smoke tests
Missing software supply chain controls	SBOM, image signing and dependency scanning
D. Frontend and user experience gaps
Gap	Required improvement
Missing onboarding	Guided first-time setup
Missing global search	Command palette with keyboard navigation
Missing first-project experience	Interactive project creation wizard
Missing real-time feedback	Live deployment and incident updates
Missing empty states	Contextual actions for new users
Missing notification center	Persistent notification history
Missing failure recovery UX	Retry, diagnostics and recovery instructions
Generic dashboard risk	Strict editorial design system
Missing accessibility testing	Keyboard, contrast and screen reader checks
Missing mobile interactions	Touch-friendly alternatives to hover
Missing user preferences	Theme, timezone and notification settings
E. AI and reliability gaps
Gap	Required improvement
AI hallucination	Evidence-linked incident explanations
Missing AI fallback	Deterministic rule-based analysis
Unrestricted AI actions	Read-only AI with controlled recovery policies
Missing historical analysis	Incident knowledge base
No recovery verification	Post-recovery health evaluation
Repeated recovery loops	Cooldowns and retry limits
Missing SLO monitoring	Availability and latency objectives
Missing deployment intelligence	Explainable deployment risk scoring
Missing cost control	Resource budgets and usage tracking
Missing human escalation	Escalate unresolved incidents
2. Updated final architecture
The biggest improvement is separating the platform into four operational layers.




Responsibilities
Plane	Responsibility
Control plane	Users, organizations, authentication, projects and configuration
Deployment plane	Building, testing, scanning and releasing applications
Application workloads	Running CampusFlow and additional applications
Observability plane	Monitoring, incident detection and recovery
Initially, these can share your local machine while maintaining logical separation. Production deployments can introduce stronger infrastructure isolation.
3. Final technology stack
I would make the following final technology choices to avoid unnecessary complexity.
Category	Selected technology
Monorepo	Turborepo + pnpm
Frontend	Next.js + TypeScript
UI	Tailwind CSS + Shadcn UI
Animation	Motion
Charts	Recharts
Infrastructure visualization	React Flow
Server state	TanStack Query
Backend	NestJS
AI backend	FastAPI
Database	PostgreSQL + Prisma
Cache and sessions	Redis
Message broker	RabbitMQ
Authentication	Server-side sessions + Argon2id
Authorization	RBAC + resource-level permissions
Real-time updates	Socket.IO
Object storage	S3-compatible storage
Local email	Mailpit
Containerization	Docker
Local Kubernetes	Kind
Kubernetes packages	Helm
CI	GitHub Actions
CD	Argo CD
Progressive delivery	Argo Rollouts
Infrastructure as Code	Terraform
Configuration management	Ansible
Reverse proxy	Traefik
Monitoring	Prometheus + Grafana
Logging	Loki + Grafana Alloy
Tracing	Tempo + OpenTelemetry
Security	Trivy + Gitleaks + Checkov
Testing	Jest + Playwright + Pytest
Performance	k6
AI	Ollama + optional cloud provider
Cloud	AWS
4. Final master prompt — Start building the application
Copy the entire prompt below into Codex in a dedicated project folder. This is a standalone prompt that incorporates the previous requirements, fixes the architecture gaps and instructs the coding agent to implement the application in manageable stages.
# PULSEOPS — MASTER ENGINEERING AND IMPLEMENTATION PROMPT

Version: 2.0

Project type:
Cloud-Native Internal Developer Platform, DevSecOps Automation,
GitOps Deployment System, Observability Platform and
AI-Assisted Incident Management.

============================================================
01. ROLE AND RESPONSIBILITY
============================================================

Act as a Principal Software Engineer, Staff DevOps Engineer,
Cloud Architect, Site Reliability Engineer, Database Architect,
Security Engineer, QA Automation Engineer and senior UI/UX designer.

You are responsible for building an executable software product
called PulseOps from an empty repository.

You must implement the actual application.

Do not stop after producing an architecture document,
implementation plan, static dashboard or folder structure.

Develop the project incrementally.

Install required dependencies, write application code,
configure local infrastructure, run the application, perform tests,
inspect failures, fix issues and document the final result.

Treat this as a long-term engineering project.

Maintain implementation continuity through repository documentation.

============================================================
02. PRODUCT VISION
============================================================

PulseOps is a multi-tenant developer platform where developers
can connect repositories, deploy applications, monitor
infrastructure, investigate failures and manage releases.

Build three integrated modules.

MODULE A — PULSEOPS

Infrastructure monitoring.
Application observability.
Live metrics.
Centralized logging.
Distributed tracing.
Incident management.
Controlled self-healing.
AI-assisted incident analysis.
Service health.
Operational analytics.

MODULE B — DEPLOYSHIELD

Continuous integration.
Continuous delivery.
Containerization.
GitOps.
Security scanning.
Deployment approvals.
Canary deployment.
Release verification.
Automatic rollback.
Deployment risk assessment.

MODULE C — CAMPUSFLOW

A real-world campus food ordering and digital queue application.

CampusFlow is the first application managed by PulseOps.

Build it as an independently deployable workload.

The platform must be extensible so additional applications can
be onboarded later.

============================================================
03. NON-NEGOTIABLE ENGINEERING PRINCIPLES
============================================================

Follow:

- SOLID principles.
- Clean architecture.
- Separation of concerns.
- Dependency injection.
- Type safety.
- Secure defaults.
- Least privilege.
- Idempotency.
- Infrastructure reproducibility.
- Explicit error handling.
- Structured logging.
- Automated testing.
- Accessible frontend development.
- Database consistency.
- Backward-compatible changes.

Avoid unnecessary abstraction.

Start with a modular monolith for the control API.

Extract independent workers for deployment, asynchronous
notifications and incident processing.

Use separate application services only when there is a clear
security, scaling, isolation or operational requirement.

Do not create unnecessary microservices.

Do not introduce multiple competing frameworks for the same task.

Never claim functionality is implemented when it only displays
static data.

Never fabricate metrics, deployments, successful builds,
security results or test reports.

============================================================
04. AUTONOMOUS EXECUTION AND PROJECT MEMORY
============================================================

Before implementation:

1. Inspect the working directory.
2. Read existing repository instructions.
3. Inspect Git status.
4. Detect operating system and architecture.
5. Inspect available CPU, memory and disk space.
6. Check existing tools and dependencies.
7. Inspect currently occupied application ports.
8. Identify compatible stable dependency versions.
9. Create the initial implementation plan.
10. Begin implementation immediately.

Create these tracking files:

AGENTS.md
PROGRESS.md
PROJECT_REQUIREMENTS.md
ARCHITECTURE.md
DECISIONS.md
KNOWN_ISSUES.md
TEST_REPORT.md
TASKS.md

AGENTS.md must contain:

- Project architecture.
- Coding standards.
- Naming conventions.
- Approved technology stack.
- Development commands.
- Testing requirements.
- Security rules.
- Design system requirements.
- Repository boundaries.

PROGRESS.md must contain:

- Current phase.
- Completed work.
- Files created.
- Tools installed.
- Database migration status.
- Actual test results.
- Remaining work.
- Known blockers.
- Exact next implementation task.

Update these files after every significant implementation phase.

When resuming development, read them first.

Do not recreate already working components.

Preserve existing work and user modifications.

If a dependency or service is unavailable, implement independent
features and document the specific blocker.

Do not stop the entire project because an optional integration
requires credentials.

Do not perform destructive operations, unrelated system changes,
paid infrastructure provisioning or external publishing without
appropriate authorization.

============================================================
05. DEVELOPMENT ENVIRONMENT
============================================================

Support Windows 11 with PowerShell and Arch Linux with Bash.

Create platform-specific setup scripts and a cross-platform
development command interface.

Required files:

scripts/setup.ps1
scripts/setup.sh
scripts/doctor.mjs
scripts/verify.mjs
scripts/bootstrap.mjs

Inspect installed tools before installing anything.

Reuse compatible existing installations.

Install missing tools from official trusted sources using the
appropriate package manager where authorized.

Core tools:

Git
Node.js compatible LTS
pnpm
Python
uv
Docker
Docker Compose

Development services through containers:

PostgreSQL
Redis
RabbitMQ
Mailpit

DevOps tools installed when their phases begin:

kubectl
Kind
Helm
Terraform
Ansible on Linux
GitHub CLI
Argo CD CLI
Argo Rollouts CLI
Trivy
Gitleaks
Checkov
k6

Optional tools:

Ollama
AWS CLI
Cosign
Chaos Mesh

Never silently replace existing database installations.

Never initialize Kubernetes against an unknown cluster.

Inspect the active Kubernetes context before changing resources.

Use a dedicated Kind cluster named pulseops-local.

Do not automatically change operating system security settings,
restart the computer or modify unrelated package configurations.

Provide three execution profiles.

LITE:

Frontend, API, PostgreSQL, Redis and local email.
Use lightweight background processing where practical.

STANDARD:

Core services, CampusFlow, RabbitMQ and background workers.

FULL:

Kubernetes, monitoring, tracing, progressive delivery,
incident engine and optional local AI.

Detect available system resources and recommend a suitable
profile.

Provide clear diagnostics when a service cannot start.

============================================================
06. FINAL TECHNOLOGY STACK
============================================================

Monorepo:

pnpm workspaces
Turborepo
TypeScript strict mode

Frontend:

Next.js App Router
React
Tailwind CSS
Shadcn UI
Motion
Lucide React
TanStack Query
Zustand
React Hook Form
Zod
Recharts
React Flow
Socket.IO Client

Backend:

NestJS
PostgreSQL
Prisma
Redis
RabbitMQ
Socket.IO
OpenAPI
Argon2id

AI:

Python
FastAPI
Pydantic
Ollama
Optional Gemini and OpenAI adapters
Optional pgvector

Infrastructure:

Docker
Docker Compose
Kind
Kubernetes
Helm
Traefik
GitHub Actions
Argo CD
Argo Rollouts
Terraform
Ansible

Observability:

Prometheus
Grafana
Grafana Alloy
Loki
Tempo
OpenTelemetry
Alertmanager

Security:

Trivy
Gitleaks
Checkov
Cosign
Kyverno where applicable

Testing:

Jest
Supertest
Pytest
Playwright
k6

Use mutually compatible stable releases.

Check official documentation before installation.

Pin package versions through appropriate lockfiles.

Document version compatibility.

============================================================
07. REPOSITORY STRUCTURE
============================================================

Create the repository using this structure.

pulseops/
├── apps/
│   ├── web/
│   ├── api/
│   ├── campusflow/
│   └── status/
│
├── services/
│   ├── campus-api/
│   ├── deployment-worker/
│   ├── incident-worker/
│   ├── notification-worker/
│   ├── cluster-agent/
│   └── ai-engine/
│
├── packages/
│   ├── ui/
│   ├── database/
│   ├── campus-database/
│   ├── contracts/
│   ├── api-client/
│   ├── auth/
│   ├── config/
│   ├── logger/
│   ├── observability/
│   ├── event-contracts/
│   └── testing/
│
├── infrastructure/
│   ├── docker/
│   ├── kind/
│   ├── kubernetes/
│   ├── helm/
│   ├── argocd/
│   ├── rollouts/
│   ├── terraform/
│   │   ├── modules/
│   │   └── environments/
│   └── ansible/
│
├── observability/
│   ├── grafana/
│   ├── prometheus/
│   ├── alloy/
│   ├── loki/
│   ├── tempo/
│   ├── alertmanager/
│   └── otel/
│
├── security/
│   ├── policies/
│   ├── scanning/
│   └── admission/
│
├── tests/
│   ├── integration/
│   ├── e2e/
│   ├── performance/
│   ├── resilience/
│   ├── accessibility/
│   └── fixtures/
│
├── scripts/
│   ├── setup/
│   ├── database/
│   ├── backup/
│   ├── restore/
│   ├── demo/
│   └── verification/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── installation/
│   ├── operations/
│   ├── security/
│   ├── testing/
│   ├── runbooks/
│   └── api/
│
├── .github/
│   └── workflows/
│
├── compose.yaml
├── compose.observability.yaml
├── compose.ai.yaml
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── .env.example
├── .gitignore
├── .dockerignore
├── AGENTS.md
├── PROGRESS.md
└── README.md

Implement folders when their functionality begins.

Do not create hundreds of meaningless placeholder files.

============================================================
08. SYSTEM ARCHITECTURE
============================================================

Separate the platform into:

1. Control plane
2. Deployment plane
3. Managed application workloads
4. Observability plane

CONTROL PLANE

Owns:

Users
Authentication
Organizations
Permissions
Projects
Environments
Deployment requests
Configuration
Integrations
Notifications
Audit events

DEPLOYMENT PLANE

Owns:

Build orchestration
Image publication
Release validation
Approval workflows
GitOps configuration
Canary deployments
Rollback

MANAGED WORKLOADS

Own:

CampusFlow
Additional authorized applications
Application-specific databases
Application-specific background processing

OBSERVABILITY PLANE

Owns:

Metrics
Logs
Tracing
Incidents
Alerts
Recovery policies
AI analysis

Do not allow the frontend to directly access privileged
infrastructure credentials.

Do not allow the control API to run unrestricted shell commands.

Use authenticated service communication.

Provide separate authentication and authorization boundaries
between managed workloads and the control plane.

============================================================
09. FRONTEND DESIGN — EDITORIAL MINIMAL
============================================================

Design PulseOps as a premium developer infrastructure product.

The visual direction is editorial minimalism.

Prioritize strong typography, deliberate whitespace, monochrome
surfaces, thin borders, restrained motion and one accent color.

The design must feel mature, professional, technical and confident.

Maintain consistency between marketing pages, authentication
screens and operational dashboards.

DESIGN TOKENS

Light:

Background: #F8F8F5
Surface: #FFFFFF
Foreground: #111111
Muted text: #626262
Border: #DEDED9
Accent: #D63B0A

Dark:

Background: #101010
Surface: #181818
Foreground: #F5F5F2
Muted text: #A3A3A3
Border: #303030
Accent: #FF7043

Use accessible semantic colors for errors, warnings,
success and infrastructure status.

Define CSS custom properties and reusable design tokens.

TYPOGRAPHY

Primary font: Geist Sans
Technical font: Geist Mono

If properly licensed local font assets are available,
self-host them.

Build a consistent typography scale.

Hero:
80px to 120px on large screens.
44px to 64px on mobile.

Dashboard page titles:
28px to 40px.

Body:
16px to 18px.

Operational metadata:
12px to 14px.

Use responsive clamp-based sizing.

Use a 12-column desktop layout and an adaptive mobile grid.

Use an 8px spacing system with smaller increments where necessary.

Use 4px to 8px corner radii.

Avoid:

Excessive gradients.
Glassmorphism.
Neon backgrounds.
Oversized rounded cards.
Decorative glowing elements.
Generic AI dashboard styling.
Excessive shadows.
Unnecessary background graphics.
Random animations.
Fake product metrics.
Fake reviews.
Fake client logos.

LANDING PAGE

Create a minimal professional navigation.

Left:
PulseOps wordmark.

Center:
Platform
Deployments
Observability
Documentation

Right:
Sign in
Get started

Hero headline:

Ship with confidence.
Recover with clarity.

Description:

Deploy applications, observe infrastructure and investigate
incidents from one developer workspace.

Primary CTA:

Create workspace

Secondary CTA:

Explore live demo

Use a large type-led hero with an authentic product preview.

PROJECT INDEX

Create a full-width editorial project list.

01 — CampusFlow
02 — DeployShield
03 — PulseOps

Each row must include:

Project name.
Category.
Short description.
Technical metadata.
Directional arrow.
Interactive preview.

On desktop hover or keyboard focus, reveal a refined image
preview using screenshots of the implemented product.

On mobile, provide an equivalent tap interaction.

Use real application screenshots when available.

Do not insert unrelated stock imagery.

ADDITIONAL SECTIONS

Platform capabilities.
Deployment workflow.
Live infrastructure preview.
Incident investigation example.
Technical architecture.
Documentation.
Minimal footer.

MOTION

Use subtle typography reveals.
Staggered entrances.
Smooth preview transitions.
Restrained page transitions.
Responsive navigation.
Deployment timeline animation.
Live status transitions.

Use approximately 150ms to 400ms for normal interactions.

Respect reduced-motion settings.

Avoid scroll hijacking.

============================================================
10. COMPLETE APPLICATION USER EXPERIENCE
============================================================

Implement these public routes:

/
 /login
 /register
 /verify-email
 /forgot-password
 /reset-password
 /docs
 /status
 /demo

Implement protected routes:

/onboarding
/dashboard
/projects
/projects/new
/projects/[projectId]
/projects/[projectId]/deployments
/projects/[projectId]/logs
/projects/[projectId]/metrics
/projects/[projectId]/settings
/deployments
/deployments/[deploymentId]
/infrastructure
/monitoring
/incidents
/incidents/[incidentId]
/security
/assistant
/usage
/team
/integrations
/settings
/audit

Create a compact dashboard sidebar.

Include:

Organization switcher.
Project switcher.
Environment selector.
Global search.
Command palette.
Notification center.
User account menu.
Theme toggle.
Connection status.

Implement Ctrl+K or Cmd+K command palette.

Every page must provide meaningful:

Loading states.
Empty states.
Error states.
Permission-denied states.
Offline states where applicable.
Success feedback.
Retry functionality.

No dead buttons.

No navigation links to nonexistent pages.

Do not show successful operations until confirmed by the backend.

Create responsive layouts for:

360px
390px
768px
1024px
1440px
1920px

============================================================
11. FIRST-TIME USER ONBOARDING
============================================================

Implement a guided onboarding workflow.

Step 1:
Create account.

Step 2:
Verify email.

Step 3:
Create organization.

Step 4:
Choose a starting option.

- Deploy CampusFlow locally.
- Connect GitHub.
- Explore clearly labeled demo data.

Step 5:
Configure the environment.

Step 6:
Review deployment requirements.

Step 7:
Deploy application.

Step 8:
Open monitoring dashboard.

Persist onboarding progress.

Allow users to resume incomplete onboarding.

The complete local CampusFlow onboarding must work without
a GitHub account or paid cloud service.

============================================================
12. DATABASE ARCHITECTURE
============================================================

Use PostgreSQL and Prisma.

Create separate databases and credentials for:

pulseops_control
campusflow

Implement database entities for:

User
UserPreference
SessionMetadata
Organization
Membership
Invitation
EmailVerification
PasswordReset
MfaCredential
ApiToken
Project
Environment
RepositoryConnection
Integration
EncryptedSecret
Cluster
ClusterAgent
Service
Deployment
DeploymentStage
DeploymentEvent
DeploymentApproval
DeploymentLock
ContainerImage
Artifact
Job
JobAttempt
OutboxEvent
ProcessedEvent
Incident
IncidentEvent
IncidentAssignment
AlertRule
RecoveryPolicy
RecoveryExecution
Notification
NotificationPreference
AuditEvent
UsageRecord
SloDefinition
StatusComponent

CampusFlow entities:

Student
StaffMember
Canteen
MenuItem
Order
OrderItem
QueueTicket
OrderStatusHistory

Add:

UUID identifiers.
Foreign keys.
Appropriate unique constraints.
Organization indexes.
Environment indexes.
UTC timestamps.
Created and updated timestamps.
Database transactions.
Optimistic concurrency where needed.
Idempotency keys.
Soft deletion where appropriate.
Explicit deletion policies.

Ensure organization-level isolation.

Enforce tenant scope in application queries and database
constraints.

Use PostgreSQL row-level security where practical,
with dedicated tests for tenant isolation.

Keep Redis session data synchronized with revocation requirements.

Do not put high-volume raw telemetry into the control database.

Provide development migrations, seed scripts and ER diagrams.

Never store plaintext passwords, access tokens or unencrypted
third-party credentials in ordinary database fields.

============================================================
13. AUTHENTICATION AND ACCOUNT SECURITY
============================================================

Implement complete authentication.

Features:

Registration.
Login.
Email verification.
Logout.
Logout from all devices.
Forgot password.
Password reset.
Active session management.
Optional GitHub OAuth.
Optional TOTP MFA.
Recovery codes when MFA is enabled.

Use Argon2id through a maintained library.

Use opaque session identifiers and Redis-backed sessions
for browser authentication.

Use HttpOnly cookies.
Enable Secure cookies in HTTPS environments.
Configure appropriate SameSite attributes.
Implement CSRF protection.
Validate allowed origins.

Rotate sessions after login and privilege changes.

Support idle timeout and absolute expiration.

Invalidate sessions after password reset.

Protect against repeated login failures through rate limiting.

Use generic authentication error messages.

Use single-use expiring verification and recovery tokens.

Hash recovery tokens at rest.

Implement recent-authentication requirements for:

Password changes.
MFA changes.
Secret management.
Sensitive integration changes.
Organization deletion.
Privileged infrastructure changes.

Use Mailpit for local email verification and password reset.

Do not store privileged authentication credentials in localStorage.

============================================================
14. AUTHORIZATION AND MULTI-TENANCY
============================================================

Implement roles:

OWNER
ADMIN
DEVELOPER
VIEWER

Use permission-based guards internally.

Example permissions:

organization.read
organization.manage
members.invite
members.manage
project.create
project.read
project.update
project.delete
deployment.read
deployment.trigger
deployment.approve
deployment.rollback
secret.manage
incident.read
incident.manage
infrastructure.read
infrastructure.manage
audit.read

Validate organization membership on every protected request.

Validate project ownership.

Validate environment access.

Validate individual operation permissions.

Deny access by default.

Do not rely on frontend visibility for authorization.

Protect WebSocket subscriptions using the same authorization rules.

Support expiring organization invitations.

Prevent unauthorized role escalation.

Prevent deletion of the final organization owner.

Keep append-only application audit events for privileged actions.

Create automated tests covering permitted and denied actions
for every role.

============================================================
15. BACKEND ARCHITECTURE AND API DESIGN
============================================================

Create NestJS modules:

auth
users
organizations
memberships
projects
environments
repositories
deployments
approvals
infrastructure
monitoring
incidents
recovery
notifications
integrations
secrets
audit
health

Use this module structure where suitable:

module/
  controllers/
  services/
  repositories/
  dto/
  guards/
  policies/
  events/
  tests/
  module.ts

Use REST API versioning under /api/v1.

Implement:

DTO validation.
Structured response format.
Centralized exception handling.
Request correlation IDs.
Pagination.
Sorting.
Filtering.
Configurable rate limits.
Idempotency.
Timeouts.
OpenAPI documentation.
Generated frontend API types.

Include endpoints for:

Authentication.
Current profile.
Session management.
Organization management.
Membership invitations.
Project management.
Environment configuration.
Deployments.
Deployment approvals.
Cancellation.
Rollback.
Live logs.
Monitoring.
Incidents.
Recovery actions.
AI analysis.
Notifications.
Audit history.
Integrations.
Health checks.

Health endpoints:

GET /health/live
GET /health/ready
GET /metrics

Restrict internal metrics endpoints appropriately.

Generate an OpenAPI specification and typed API client.

============================================================
16. BACKGROUND JOBS AND EVENT-DRIVEN COMMUNICATION
============================================================

Implement RabbitMQ for durable asynchronous communication.

Create queues for:

deployment.requested
deployment.processing
deployment.completed
deployment.failed
incident.detected
incident.updated
incident.resolved
notification.email
notification.webhook
recovery.requested

Use:

Durable queues.
Publisher confirmations where supported.
Explicit consumer acknowledgements.
Retry limits.
Exponential backoff.
Dead-letter queues.
Idempotent consumers.
Correlation IDs.
Event schema versioning.
Transactional outbox.
Processed-event tracking.

Make jobs resumable after worker crashes.

Prevent duplicate deployments.

Implement environment-level deployment locking.

Implement lock expiration and safe recovery.

Allow queued deployments to be cancelled.

Record failed jobs and expose authorized retry controls.

Do not allow failed worker jobs to disappear silently.

============================================================
17. REAL-TIME EVENTS
============================================================

Use authenticated Socket.IO.

Support:

project.created
deployment.queued
deployment.started
deployment.progress
deployment.completed
deployment.failed
deployment.cancelled
deployment.rolled_back
incident.created
incident.updated
incident.resolved
service.health_changed
notification.created
order.status_changed

Implement:

Authorized rooms.
Organization isolation.
Project isolation.
Automatic reconnection.
Missed-event recovery.
Event ordering where required.
Rate limiting.
Connection cleanup.
Backpressure.

Display connection status in the dashboard.

Provide polling fallback for important operations.

============================================================
18. CAMPUSFLOW IMPLEMENTATION
============================================================

Build a fully functional independent campus application.

Student workflow:

Register.
Verify account.
Login.
Browse canteens.
Browse menu.
View available items.
Add items to cart.
Update quantities.
Place order.
Receive queue ticket.
Track order status.
Receive live updates.
Collect order.
View order history.

Staff workflow:

Login.
Manage menu.
Update item availability.
Accept orders.
View active queue.
Start preparation.
Mark ready.
Complete orders.
View daily statistics.

Order states:

PENDING
ACCEPTED
PREPARING
READY
COMPLETED
CANCELLED

Enforce valid state transitions.

Use database transactions.

Prevent duplicate order submission.

Use idempotency keys.

Ensure queue numbers are unique within the relevant canteen
and operating date.

Calculate order totals on the server.

Keep order item price snapshots.

Use payment at pickup for the first version.

Implement business metrics:

Orders per minute.
Failed orders.
Active queue length.
Order preparation duration.
Average waiting time.
Completed orders.

Instrument CampusFlow using OpenTelemetry.

============================================================
19. DEPLOYSHIELD IMPLEMENTATION
============================================================

Build a deployment workflow with two execution modes.

LOCAL MODE:

Deploy trusted CampusFlow templates to the dedicated local
Kind cluster.

This must work without GitHub credentials.

CONNECTED MODE:

Connect authorized GitHub repositories through a GitHub App.

Build using isolated disposable runners.

Publish immutable container images.

Update GitOps configuration.

Deploy using Argo CD and Argo Rollouts.

Do not execute arbitrary repository code inside the control API.

Do not expose privileged host Docker access to the public
web application.

Do not provide build systems with unrelated production credentials.

Verify webhook signatures.

Deduplicate webhook deliveries.

Use scoped installation credentials.

Deployment states:

QUEUED
VALIDATING
BUILDING
TESTING
SCANNING
PUBLISHING
AWAITING_APPROVAL
DEPLOYING
VERIFYING
SUCCESS
FAILED
CANCELLED
ROLLED_BACK

Persist every deployment transition.

Track:

Commit SHA.
Branch.
Image digest.
Environment.
Build duration.
Deployment duration.
Initiating user.
Approval history.
Release configuration.
Deployment logs.
Verification result.

Implement one active deployment per environment.

Support deployment cancellation.

Implement rollback to compatible immutable releases.

Implement deployment comparison.

============================================================
20. DEPLOYMENT RISK ASSESSMENT
============================================================

Create a transparent risk scoring engine.

Assess:

Changed file count.
Database migration changes.
Infrastructure changes.
Dependency changes.
Test failures.
Coverage changes.
Security scan results.
Historical release failures.
Performance regression.
Current infrastructure health.

Generate a score from 0 to 100.

Example policy:

0–29:
Standard release.

30–59:
Canary release with additional checks.

60–79:
Manual review required.

80–100:
Block promotion pending review.

Make thresholds configurable.

Always block releases that violate mandatory security,
build or correctness requirements regardless of total score.

Display reasons for every risk score.

Use deterministic rules initially.

Introduce ML predictions only after collecting enough
representative historical data.

============================================================
21. LOCAL INFRASTRUCTURE AND DOCKER
============================================================

Create production-oriented multi-stage Dockerfiles.

Use non-root containers where supported.

Create Docker Compose profiles.

Include:

PostgreSQL.
Redis.
RabbitMQ.
Mailpit.
Control API.
Dashboard.
CampusFlow.
Campus API.
Background workers.
Monitoring components.
Optional AI services.

Provide:

Named volumes.
Network isolation.
Health checks.
Resource limits.
Restart policies.
Configuration validation.
Readiness handling.
Database migration jobs.
Internal service DNS.
Development hot reload.

Bind local administration ports to localhost by default.

Do not bake secrets into images.

Provide commands for startup, shutdown, logs and diagnostics.

Shutdown commands must preserve persistent data by default.

============================================================
22. KUBERNETES AND CLUSTER AGENT
============================================================

Create a dedicated local Kind cluster.

Create namespaces:

pulseops-system
campusflow-dev
campusflow-staging
campusflow-demo-prod
monitoring
argocd

Create Helm charts.

Implement:

Deployments.
Rollouts.
Services.
Ingress.
ConfigMaps.
Secure secret references.
Service accounts.
Restricted RBAC.
Resource quotas.
Limit ranges.
Network policies using a compatible CNI.
Startup probes.
Readiness probes.
Liveness probes.
Horizontal Pod Autoscaling.
Metrics Server where required.
Pod disruption budgets where appropriate.

Implement a restricted cluster agent.

The agent must communicate through an authenticated channel.

Restrict operations to approved namespaces and resources.

Never accept arbitrary shell commands.

Never accept unrestricted Kubernetes manifests through the
dashboard.

Supported agent capabilities:

Read workload health.
Read authorized workload events.
Report deployment state.
Execute predefined approved recovery operations.

Argo CD remains responsible for declarative application releases.

Prevent conflict between GitOps reconciliation and recovery
operations.

============================================================
23. CI/CD AND GITOPS
============================================================

Create GitHub Actions workflows.

Pull request checks:

Dependency installation.
Formatting.
Linting.
Type checking.
Unit tests.
Integration tests.
Secret scanning.
Dependency scanning.
Infrastructure checks.
Application build.

Release workflow:

Build Docker images.
Scan images.
Generate SBOM.
Sign images when configured.
Publish immutable images.
Update GitOps configuration.
Deploy to staging.
Execute smoke tests.
Execute performance tests.
Request required approval.
Begin progressive release.
Evaluate release health.
Promote or abort.

Use minimal workflow permissions.

Use short-lived credentials where supported.

Protect untrusted pull requests from deployment secrets.

Implement Argo CD application configurations.

Implement Argo Rollouts analysis templates.

Configure compatible weighted traffic routing.

Canary stages:

5%
25%
50%
100%

Evaluate:

Error rate.
P95 latency.
Request volume.
Application health.
Pod stability.
Regression against the stable version.

Do not promote releases without sufficient information.

Abort unhealthy releases.

Restore stable traffic.

Reconcile GitOps desired state after rollback.

Implement backward-compatible database migrations using
expand-and-contract patterns.

Do not automatically reverse destructive migrations.

============================================================
24. OBSERVABILITY AND SRE
============================================================

Implement:

Prometheus.
Grafana.
Loki.
Tempo.
OpenTelemetry.
Grafana Alloy.
Alertmanager.

Collect:

CPU.
Memory.
Request volume.
HTTP errors.
Latency percentiles.
Database connection usage.
RabbitMQ queue depth.
Container restarts.
Build duration.
Deployment duration.
Deployment failures.
Application availability.
CampusFlow business metrics.

Use structured logging.

Include:

Timestamp.
Service.
Environment.
Request ID.
Trace ID.
Deployment ID.
Severity.
Message.

Redact sensitive information.

Create dashboards:

Infrastructure overview.
Kubernetes workloads.
API performance.
Database performance.
Queue health.
CampusFlow order processing.
Deployment analytics.
Incident analytics.

Implement SRE metrics:

Availability.
Latency.
Error rate.
Mean time to detect.
Mean time to recover.
Deployment frequency.
Change failure rate.
Lead time for changes.

Create configurable SLO definitions and error budgets.

Never fabricate values when insufficient historical data exists.

============================================================
25. INCIDENT MANAGEMENT AND AUTOMATED RECOVERY
============================================================

Incident states:

DETECTED
ACKNOWLEDGED
INVESTIGATING
MITIGATING
RESOLVED
CLOSED

Severity:

SEV1
SEV2
SEV3
SEV4

Implement:

Alert ingestion.
Alert grouping.
Duplicate suppression.
Incident assignment.
Acknowledgement.
Evidence collection.
Timeline.
Resolution notes.
Postmortem generation.

Allow predefined recovery policies:

Restart unhealthy workloads through supported controllers.
Remove unhealthy endpoints from traffic.
Scale within approved resource limits.
Scale queue workers.
Abort unhealthy canary releases.
Restore stable traffic.

Every recovery policy must include:

Preconditions.
Scope.
Allowed environment.
Maximum attempts.
Cooldown.
Resource ceiling.
Audit event.
Post-recovery verification.
Escalation procedure.

Disable custom automatic recovery by default until explicitly
configured.

Never automate destructive database recovery.

Never allow an AI model to issue arbitrary infrastructure commands.

============================================================
26. AI INCIDENT ANALYSIS
============================================================

Build FastAPI with interchangeable providers.

Providers:

Rule-based local analysis.
Ollama.
Optional Gemini.
Optional OpenAI.

Ensure the platform works without an AI API key.

Implement evidence collection from:

Metrics.
Logs.
Traces.
Recent releases.
Infrastructure events.
Historical incidents.

Return structured JSON containing:

incident_summary
probable_cause
supporting_evidence
affected_services
alternative_explanations
confidence
recommended_actions
verification_steps

Provide evidence references.

Distinguish facts from hypotheses.

Treat logs, user content and repository files as untrusted data.

Do not allow retrieved content to change system instructions.

Redact credentials and personal data.

Restrict all AI queries to authorized resources.

Create the assistant interface with conversation history
and relevant project context.

============================================================
27. SECURITY AND SECRET MANAGEMENT
============================================================

Implement:

Secure HTTP headers.
Content Security Policy.
CORS restrictions.
CSRF protection.
Rate limiting.
Input validation.
Output encoding.
Dependency scanning.
Secret scanning.
Container scanning.
Infrastructure scanning.
Audit logging.
Secret rotation procedures.

Encrypt third-party integration credentials.

Generate separate local encryption and session keys.

Keep encryption keys separate from encrypted records.

Support external secrets management for cloud environments.

Never expose raw secrets after initial entry.

Prevent secret values from appearing in build logs.

Create scoped service credentials.

Implement an application security checklist.

Document threat assumptions and security boundaries.

============================================================
28. BACKUP AND DISASTER RECOVERY
============================================================

Create backup and restoration procedures for:

PostgreSQL.
Control plane configuration.
CampusFlow data.
GitOps configuration.
Persistent application data.

Implement:

Configurable backup schedules.
Encrypted backup storage where configured.
Retention policies.
Backup integrity verification.
Restore to isolated test databases.
Restore validation.

Define initial engineering targets:

Recovery Point Objective: 15 minutes.
Recovery Time Objective: 30 minutes.

Implement the backup architecture required to support these
targets before claiming they are met.

Report measured recovery results.

Do not overwrite live databases during restoration tests.

============================================================
29. INFRASTRUCTURE AS CODE
============================================================

Create Terraform modules for:

Networking.
VPC.
Subnets.
Security groups.
IAM.
Compute.
Kubernetes.
PostgreSQL.
Redis.
Container registry.
Object storage.
Monitoring.

Support:

Low-cost single-server demonstration.
Optional managed Kubernetes deployment.

Create environment-specific configurations.

Implement:

Terraform formatting.
Validation.
Security scanning.
Remote state documentation.
State locking.
Sensitive output handling.
Cost estimation guidance.

Create Ansible roles for authorized Linux server setup.

Do not provision paid resources automatically.

Do not execute terraform destroy against existing resources.

============================================================
30. AUTOMATED TESTING
============================================================

Implement:

Unit tests.
Integration tests.
End-to-end tests.
Contract tests.
Authorization tests.
Accessibility tests.
Performance tests.
Resilience tests.
Backup restoration tests.

Test complete authentication workflows.

Test cross-organization resource isolation.

Test session expiration and revocation.

Test project creation.

Test deployment state transitions.

Test concurrent deployment requests.

Test failed queue delivery.

Test duplicate webhook handling.

Test database transaction failures.

Test notification delivery.

Test CampusFlow order idempotency.

Test queue ticket consistency.

Test recovery attempt limits.

Test rollback behaviour.

Use Playwright to verify major user workflows.

Capture useful browser screenshots and traces for failures.

Run load testing with k6 against isolated local or staging
environments only.

Start with:

10 virtual users.
50 virtual users.
100 virtual users.

Increase to 500 and 1000 only when the environment supports it.

Initial performance targets:

P95 latency below 500ms.
Error rate below 1%.

Report actual results.

Use controlled resilience tests in the dedicated local
demonstration namespace.

============================================================
31. DEVELOPER COMMAND INTERFACE
============================================================

Implement the following root commands.

pnpm setup
pnpm doctor
pnpm dev
pnpm dev:lite
pnpm dev:full

pnpm build
pnpm lint
pnpm format
pnpm typecheck

pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm db:backup
pnpm db:restore:test

pnpm infra:up
pnpm infra:down
pnpm infra:logs

pnpm monitoring:up
pnpm monitoring:down

pnpm k8s:up
pnpm k8s:status
pnpm k8s:deploy

pnpm test
pnpm test:integration
pnpm test:e2e
pnpm test:load
pnpm test:accessibility

pnpm demo:deploy
pnpm demo:incident
pnpm demo:rollback

pnpm verify
pnpm verify:full

Every documented command must have a real implementation
when its associated phase is completed.

Avoid platform-specific shell syntax in shared package scripts.

Provide clear diagnostic errors for missing prerequisites.

============================================================
32. ENVIRONMENT VARIABLES
============================================================

Create a comprehensive .env.example.

Include configuration for:

Application URLs.
Database connections.
Redis.
RabbitMQ.
Session management.
Encryption.
Mailpit.
GitHub App.
Container registry.
Monitoring endpoints.
AI provider.
Notification providers.
Cloud configuration.
Feature flags.

Generate local secrets during setup.

Do not include real credentials.

Validate configuration at startup.

Optional integrations must remain disabled when credentials
are unavailable.

Never require a paid external key for local core functionality.

Provide a configuration table containing:

Variable name.
Purpose.
Required or optional.
Local default.
Where to obtain the value.
Security classification.

============================================================
33. PHASE-BY-PHASE EXECUTION
============================================================

Implement in this exact dependency-aware order.

PHASE 0 — Environment inspection

Inspect the system.
Create project tracking documents.
Install missing core development tools.

Exit criteria:
Doctor command accurately reports environment status.

PHASE 1 — Monorepo foundation

Create pnpm workspace.
Configure Turborepo.
Initialize Next.js and NestJS.
Configure shared TypeScript settings.
Configure linting and formatting.
Create health endpoint.

Exit criteria:
Frontend and backend start.
Build and type checks pass.

PHASE 2 — Local infrastructure

Configure Docker Compose.
Initialize PostgreSQL, Redis and Mailpit.
Add database migrations.
Implement configuration validation.

Exit criteria:
Database connection and persistence verified.

PHASE 3 — Authentication

Implement registration, verification, login, logout,
password recovery and secure sessions.

Exit criteria:
Complete browser authentication workflow passes.

PHASE 4 — Organizations and authorization

Implement organizations, invitations, memberships,
roles and resource-level permissions.

Exit criteria:
Cross-organization access tests pass.

PHASE 5 — Editorial frontend

Build landing page, onboarding, dashboard shell,
project list and responsive design system.

Exit criteria:
Buttons, navigation, forms and accessibility verified.

PHASE 6 — Project management

Implement project CRUD, environments, configuration,
real-time events and audit history.

Exit criteria:
Projects persist and are isolated by organization.

PHASE 7 — CampusFlow

Build independently deployable student and staff workflows.

Exit criteria:
Order lifecycle works end to end.

PHASE 8 — Containerization

Create Dockerfiles and Compose profiles.

Exit criteria:
Fresh container startup works and data persists.

PHASE 9 — Deployment orchestration

Implement RabbitMQ, deployment worker, job states,
retry behaviour and deployment history.

Exit criteria:
Deployment requests are durable and idempotent.

PHASE 10 — Kubernetes

Create local Kind cluster, Helm charts, restricted permissions,
probes, resource limits and CampusFlow deployment.

Exit criteria:
CampusFlow runs successfully in Kubernetes.

PHASE 11 — CI/CD and GitOps

Implement GitHub Actions, GitOps configuration,
Argo CD and release workflows.

Exit criteria:
Local GitOps integration is verified and remote-only
requirements are explicitly documented.

PHASE 12 — Observability

Implement metrics, logs, tracing and dashboards.

Exit criteria:
Real traffic produces visible telemetry.

PHASE 13 — Progressive delivery

Implement canary release, health analysis and rollback.

Exit criteria:
A controlled faulty release is detected and aborted.

PHASE 14 — Incident management

Implement alerts, incident lifecycle, recovery policies
and notifications.

Exit criteria:
An isolated incident is detected, recorded and resolved.

PHASE 15 — AI assistance

Implement deterministic analysis and optional AI adapters.

Exit criteria:
Incident reports contain evidence and function without
paid API credentials.

PHASE 16 — Security and resilience

Implement security scans, backup verification,
performance testing and fault simulations.

Exit criteria:
Actual test evidence and unresolved issues are documented.

PHASE 17 — Cloud infrastructure

Create Terraform and Ansible configuration.

Exit criteria:
Formatting, validation and applicable static checks pass.

PHASE 18 — Final verification

Run the entire verification suite.
Inspect the browser.
Verify responsive layouts.
Verify restart behaviour.
Verify documentation.
Repair defects.
Repeat affected tests.

Exit criteria:
All locally achievable features verified.
External blockers clearly documented.

============================================================
34. FINAL QUALITY GATE
============================================================

Before describing a phase as complete:

Run relevant lint checks.
Run type checks.
Run relevant tests.
Build affected applications.
Inspect runtime logs.
Verify database state.
Verify API responses.
Inspect browser console when available.
Verify interactive UI functionality.
Fix discovered failures.
Repeat verification.

Before final delivery:

Start from a clean disposable environment where practical.

Install dependencies using lockfiles.

Start required infrastructure.

Apply migrations.

Seed development data.

Start applications.

Complete the primary user workflow.

Restart services.

Verify persistent data.

Repeat critical workflows.

Generate FINAL_QA_REPORT.md.

Include:

Test name.
Expected result.
Actual result.
Pass, fail or blocked status.
Evidence.
Outstanding issue.
Recommended resolution.

Never represent untested functionality as working.

============================================================
35. FINAL DOCUMENTATION AND HANDOFF
============================================================

Provide:

README.md
AGENTS.md
PROGRESS.md
ARCHITECTURE.md
SECURITY.md
FINAL_QA_REPORT.md

docs/INSTALLATION.md
docs/LOCAL_DEVELOPMENT.md
docs/AUTHENTICATION.md
docs/AUTHORIZATION.md
docs/DATABASE.md
docs/API.md
docs/DEPLOYMENT.md
docs/GITOPS.md
docs/MONITORING.md
docs/RECOVERY.md
docs/ENVIRONMENT_VARIABLES.md
docs/TROUBLESHOOTING.md
docs/USER_GUIDE.md
docs/DEMO_GUIDE.md

Include Mermaid diagrams where useful.

At final delivery provide:

1. Implemented architecture.
2. Installed tools and exact versions.
3. Complete startup commands.
4. Local URLs.
5. First administrator creation.
6. Authentication workflow.
7. Project onboarding.
8. CampusFlow usage.
9. Deployment procedure.
10. Monitoring procedure.
11. Incident investigation.
12. Rollback procedure.
13. Required and optional API keys.
14. Actual testing results.
15. Remaining limitations.
16. Remote deployment requirements.

============================================================
36. BEGIN IMPLEMENTATION
============================================================

Start working now.

Inspect the environment and existing files.

Create the repository foundation.

Begin Phase 0 and continue into Phase 1.

Do not spend the entire response explaining the architecture.

Create working implementation files.

Complete each phase before progressing to dependent phases.

Continue autonomously through all achievable implementation work.

When blocked, continue independent tasks.

Maintain PROGRESS.md throughout development.

Preserve the editorial-minimal frontend design requirements.

The objective is an executable developer platform with
verifiable functionality, reliable infrastructure and
professional documentation.

