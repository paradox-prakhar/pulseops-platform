# Kubernetes and local GitOps

## Running services

| Service | Local address |
| --- | --- |
| CampusFlow through Traefik | [Student and staff app](http://127.0.0.1:3210) |
| Mailpit in the development namespace | [Verification inbox](http://127.0.0.1:8036) |
| Grafana viewer with port forwarding | [Order operations](http://127.0.0.1:3310/d/campusflow/campusflow-order-operations) |

Use the numeric host. The Compose app on 3200 uses different accounts, cookies, mail and data. Register a test student on 3210 and open the verification link in the inbox on 8036. For the staff queue, use a different browser profile with the local credentials in `.local/kind-staff.txt`. This file is separate from the Compose staff credentials. Use only local test data.

## Windows bootstrap

The verified host has Docker Desktop running Linux AMD64 containers, Node 24, pnpm 12.18, kubectl and Git. Keep Docker on the local context. From the repository root on a fresh checkout run the following.

```powershell
pnpm run setup
.\scripts\prepare-kind.ps1
pnpm run doctor
pnpm test:chart
pnpm cluster:up
pnpm cluster:status
pnpm test:cluster
```

The preparation script puts verified Kind v0.31.0, Helm v3.18.6 and pinned upstream manifests in `.local`. The cluster script uses the [Kind release image](https://github.com/kubernetes-sigs/kind/releases/tag/v0.31.0) for Kubernetes 1.35.0. It checks the local Docker endpoint, the project's kubeconfig fingerprint, the node container identity and the expected context and single node. It refuses to adopt a preexisting unrecognized cluster. It never switches the user's default context. The bootstrap creates pulseops-system, campusflow-dev, campusflow-staging, campusflow-demo-prod, monitoring, argocd and a separate pulseops-ingress namespace. Only development has a deployed application.

Kind imports AMD64 images and checks the uncompressed layers. The installer pins the application by the loaded OCI manifest digest. It creates separate runtime and migration Secrets, a PostgreSQL claim, a Mailpit service, the Helm migration hook and the bootstrap Deployment. Preserve the ignored `.local` files securely with this installation. The database volume is inside the node. Deleting the cluster would discard it. The current project directory may be synced by OneDrive.

Metrics Server uses the local kubelet's public certificate and hostname and an explicit serving certificate for aggregation. The serving certificate expires after one year. ResourceQuota, LimitRange, HPA, disruption budget and network policies are in the workload chart. HPA manages one to two replicas. The database and Mailpit are local dependencies. The workload uses the private Service DNS names. The test creates a QA account and a completed order. Its short-lived network probe verifies that an unrelated pod can contact mail while its direct app and database connections are denied.

## Operator access

```powershell
kubectl --kubeconfig .local/pulseops-local.yaml --context kind-pulseops-local get pods -A
kubectl --kubeconfig .local/pulseops-local.yaml --context kind-pulseops-local -n campusflow-dev get hpa,pdb,quota,pvc
pnpm cluster:status
```

The status command opens a temporary loopback port forward, authenticates to the agent and reads observed generation, replica counts, image and Deployment events. The agent has no Service exposed. A network policy denies ordinary ingress. Its service account reads the named Deployment and Service, lists namespace events and can update only the campusflow scale subresource. The only recovery operation accepts no payload and restores a non-paused, explicitly opted-in Deployment from zero to one using the resource version. A healthy workload rejects this action. The agent never applies arbitrary manifests or executes commands. Argo CD ignores replica counts and owns release configuration. Use this setup only for development.

The cluster shares a database between replicas. Each API process relays invalidations to local Socket.IO clients and listens for notifications from other processes. Real payloads are still fetched from authenticated APIs. `pnpm test:campus` verifies cross-process updates with isolated test servers on 3201 and 3202.

## Local GitOps

After bootstrap, install the restricted [Argo CD Core](https://argo-cd.readthedocs.io/en/stable/operator-manual/core/) profile, inspect the candidate and approve the exact displayed hash once. Replace the placeholder with the reviewed 64-character hash. For subsequent code changes, run `pnpm gitops:build` before computing the new candidate. This builds the campus image and stages its digest in `.local/kind-image.txt`. Schema changes need a separate compatible migration.

```powershell
node scripts/argo-core.mjs
pnpm gitops:candidate
pnpm gitops:approve <reviewed-hash>
pnpm gitops:reconcile
```

The approval command creates a local commit in `.local/approved-releases.git`. It records the rendered manifest hash, immutable image, commit and Git bundle checksum in an immutable approval record. The local operator is trusted. No repository push or external registry is involved. The read-only Git service only accepts connections from Argo CD's repository server. Argo CD is pinned to that commit. Reconciliation verifies the live annotation, image, health and revision. Repeat `pnpm gitops:reconcile` to retry a recorded revision. Re-approving the same hash is rejected. The controller has no cluster-wide role binding. Its workload permission permits updates to the existing CampusFlow Deployment, so bootstrap must create the resource first. To avoid competing writers, cluster bootstrap stops when it detects the Argo Application.

This operator workflow is independent of Standard's template-validation queue. Terminal approval does not advance the Standard database job. The GitHub Actions workflows in `.github/workflows` check pull requests and build a manually requested main-branch OCI candidate with provenance and an SBOM. They have read-only repository permissions. Remote execution, identity-based signing, registry publication, connected staging, weighted traffic, and automated promotion require separate integration. No GitHub workflow was dispatched.

## Metrics

```powershell
node scripts/monitoring.mjs
pnpm dashboard
```

The second command holds a loopback-only port forward on 3310. Stop it with Ctrl+C. Run `pnpm test:monitoring` in another terminal after completing an order and waiting for a scrape. Grafana has anonymous viewer access only and no external Service. Prometheus discovers workload pods through the headless metrics service and scrapes every ten seconds. Dashboard counters reflect the current application processes. Mean wait excludes orders that have yet to reach READY. An empty five-minute interval has no latency sample. The availability alert covers metrics scrape failures. Prometheus storage is temporary with a six-hour or 256 MB retention limit. Grafana provisioning is reproducible. The [Full launcher](OPERATIONS.md) also configures Alloy, Loki, Tempo, Alertmanager and the operations journal. Logs and traces are ephemeral. The incident journal survives pod replacement on the same node.
