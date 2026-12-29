# PulseOps

PulseOps is a local developer platform for managing projects, checking releases and investigating incidents. Its demo application, **CampusFlow**, lets you place a student order, process it at a canteen counter and watch the service metrics change.

[Start the demo](#1-start-the-demo) · [Docker images](#prebuilt-docker-images) · [Place an order](#4-place-and-collect-an-order) · [Run a failure drill](#7-run-a-failure-drill) · [Repeat the tests](#8-repeat-the-tests) · [Troubleshooting](#troubleshooting)

![PulseOps home page showing the live API indicator, Create workspace and Explore live demo](docs/screenshots/home.png)

*The running workspace on port 3300. Choose Explore live demo to inspect the API.*

The screenshots follow a test order at The Commons. Ticket numbers, timestamps, measurements and release hashes will differ on your machine. The command output panels show captured results from the same local installation.

## 1. Start the demo

The walkthrough uses the **Full** profile on Windows x64. It runs the workspace in Docker Compose and the monitored CampusFlow instance in a dedicated local Kubernetes cluster named `pulseops-local`. You can run the demo without an AWS account, external email service or AI key.

### Returning to an existing installation

Open the **original project folder**. Start Docker Desktop, then double-click `Start-PulseOps.cmd` or run `pnpm run full` in PowerShell. Keep the terminal open for the dashboards. Skip to [the service checks](#2-check-the-services).

### First installation

1. Install Git, Node.js 24.11 or later in the 24.x line, Docker Desktop with Linux containers and Compose, and the `kubectl` client. Install Google Chrome for the automated browser tests. The launcher downloads the pinned Kind and Helm tools. You can leave Docker Desktop's built-in Kubernetes disabled.
2. Start Docker Desktop and wait for the engine. Open PowerShell in a private, preferably non-synced folder. Install the project's pnpm version if needed.

   ```powershell
   npm install --global pnpm@12.18.0
   git --version
   node --version
   pnpm --version
   docker info --format '{{.OSType}}'
   docker compose version
   kubectl version --client
   ```

   Docker should print `linux`. Use a local Docker context. If a command is missing, reopen PowerShell after installing the tool.

3. Clone this repository and check the machine. Run all remaining commands from the repository root.

   ```powershell
   git clone https://github.com/paradox-prakhar/pulseops-platform.git
   cd pulseops-platform
   pnpm run doctor
   ```

   The doctor reports tools, free memory and ports. Kind and Helm may be missing before first launch. If memory is limited, try [Lite](#smaller-profiles) for the workspace alone.

4. Install dependencies and launch the stack. Use `pnpm run setup` exactly as written to invoke the project script.

   ```powershell
   pnpm run setup
   pnpm run full
   ```

   The first run needs internet access for dependencies and container images. Setup generates local credentials and Prisma clients. The launcher starts the services, prepares the cluster, installs CampusFlow and monitoring, and checks that an unrelated pod cannot reach the database or app. Wait for the dashboard URLs. A first-run message about Helm bootstrap is expected. GitOps approval is only needed for the release drills.

> **Keep the installation private.** The inboxes and local dashboards are accessible to people on this machine. Use test data and unique passwords. Preserve `.env` and `.local` with this installation. They include credentials and cluster identity. Never commit them or share them in a screen recording.

## 2. Check the services

Use `127.0.0.1` consistently so cookies, origin checks and verification links agree. The links below open services on the computer running the demo.

| Open | What to check |
| --- | --- |
| [PulseOps workspace](http://127.0.0.1:3300) | The landing page reports **Control API online**. **Explore live demo** shows API measurements. |
| [Workspace inbox](http://127.0.0.1:8025) | Mailpit receives workspace verification, invitation and reset emails. |
| [CampusFlow](http://127.0.0.1:3210) | **The Commons** menu loads. Use this instance for the walkthrough. |
| [CampusFlow inbox](http://127.0.0.1:8036) | A separate Mailpit receives student verification emails. |
| [Operations](http://127.0.0.1:3400) | **Metrics endpoint** shows **Online** after the first scrape. An empty journal is normal. |
| [Grafana](http://127.0.0.1:3310/d/campusflow/campusflow-order-operations) | The read-only order dashboard opens with 12 panels. |

For a quick readiness check, open a **second PowerShell window** in the project folder. Both HTTP checks should return `200`. Cluster status should show at least one ready replica.

```powershell
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:4300/health/ready).StatusCode
(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3210/health/ready).StatusCode
pnpm cluster:status
```

![Infrastructure diagnostics with the control API online and PostgreSQL query timing](docs/screenshots/diagnostics.png)

*The diagnostics page refreshes every 15 seconds. Your timings will vary.*

## 3. Create a workspace and check a release

1. Open [Register](http://127.0.0.1:3300/register). Use a fresh test address such as `owner01@example.test` and a unique password of 12–128 characters.
2. When **Check your inbox** appears, open the [workspace inbox](http://127.0.0.1:8025). Find the newest message addressed to you. Follow the entire link, including the part after `#`. Confirm your registration password and sign in.
3. Enter **North Campus** as the organization name and submit. You become the owner. No default administrator password is needed.
4. Select **New project**, enter **CampusFlow**, keep **Development** as the initial environment and submit. Reload the page. The project and environment should still be there.
5. Open the project. Under **DeployShield · CampusFlow**, select **Queue Development**. Expand the newest request to see its ID, attempt number and timestamped history.
6. Wait for **awaiting approval**. The worker has validated the local template through RabbitMQ. You can select **Cancel request** to release the environment for another run. Requests expire after 30 minutes. Failed checks have a **Retry check** action.

<details>
<summary>After registration, the workspace asks you to check your inbox</summary>

![After registration, the workspace asks you to check your inbox](docs/screenshots/registration.png)

*Use the workspace inbox on port 8025. The student inbox is separate.*

</details>

![North Campus projects list with CampusFlow in Development](docs/screenshots/projects.png)

*Open CampusFlow to reach the environment and release controls.*

**What this proves.** The workspace records the request and a background worker processes it. The workspace queue and the [operator's GitOps approval](#6-prepare-the-local-release-drills) are separate. Queueing a check leaves the running Kubernetes version unchanged.

<details>
<summary>DeployShield request expanded to show validation history and awaiting approval</summary>

![DeployShield request expanded to show validation history and awaiting approval](docs/screenshots/deployshield.png)

*The open request shows what the worker checked. This demo request was cancelled after capture.*

</details>

**Optional team demo.** Use **Ctrl+K** to find the project, then **Add environment** to add Staging. Go to **Team**, send an invitation to a second test address, then select **Revoke**. Open **Audit log** and find `invitation.revoked`. To demonstrate joining instead, register and sign in as the invited address in another browser profile before following the invitation link.

## 4. Place and collect an order

CampusFlow uses separate accounts and a separate PostgreSQL database. Keep the student and staff windows side by side. Use a normal window and a private window, or two distinct browser profiles.

### Student window

1. Open [CampusFlow](http://127.0.0.1:3210), select **Sign in → Create student account** and register a new address such as `student01@example.test` with a fresh 12–128 character password.
2. Open the [CampusFlow inbox](http://127.0.0.1:8036). Follow the newest link for that student, enter the registration password, select **Verify your email** and sign in.
3. Choose **The Commons**, add **Paneer tikka bowl** and select **Place order**. If it is sold out, pick another available item from the same counter.
4. Note the ticket number. Leave the ticket open. Payment is due at pickup. No payment gateway is used.

![The Commons menu with a Paneer tikka bowl in the student bag](docs/screenshots/menu.png)

*Review the bag and select Place order.*

### Staff window

1. In the other browser profile, open [the same CampusFlow address](http://127.0.0.1:3210). Select **Sign in**.
2. Open `.local/kind-staff.txt` privately in the project folder. Use `commons@campus.test` and the generated password on that line. Staff only see their own counter. The Library Café account cannot process a Commons ticket.
3. Find the student's ticket number. Perform each action in order and watch the student window update.

| Staff action | Student sees |
| --- | --- |
| Accept order | Accepted |
| Start preparation | Preparing |
| Mark ready | Ready for pickup |
| Confirm pickup | Collected |

4. Reload the student window and select **My orders**. The ticket should still say **Collected**. For another demo, start a new order. Staff can also use **Manage menu** to change availability.

The API checks prices and availability at checkout, assigns a daily ticket number per counter and saves the order and its history. Socket.IO tells authenticated browsers when to fetch updated data.

![Staff active queue showing pending tickets and order actions](docs/screenshots/queue.png)

*Match the counter, date and ticket number. Ticket numbers restart each day.*

![Student order marked Collected with the ticket history expanded](docs/screenshots/pickup.png)

*The student can expand Ticket history to see each change.*

## 5. Follow the order in monitoring

1. Wait about 15 seconds after pickup. In [Operations](http://127.0.0.1:3400), select the refresh button. Look for **Active tickets** and **Pickups since restart**. Compare the counts before and after another order if the database already contains tickets.
2. Open [Grafana](http://127.0.0.1:3310/d/campusflow/campusflow-order-operations). Compare **Queue by canteen**, **Picked up · current pods** and **Mean wait · current pods**. Counts reset when application pods restart. The database keeps the order history.
3. Run `pnpm test:signals` in the second terminal. It sends a menu request and looks for the same request ID in a Loki log and a Tempo trace. A pass also confirms the menu database span was found and the test query value was excluded.
4. If latency and availability show a dash, run `pnpm test:load`. This sends local menu reads from two k6 clients for 15 seconds. Wait for another scrape and refresh. These two measurements require at least 20 requests in five minutes.

Prometheus checks scrape health, a 99.5% availability objective and a 500 ms p95 latency threshold. A p95 of 500 ms means 95% of measured requests finished within half a second. Grafana displays the signals. Alertmanager sends alerts to the incident journal.

![Grafana order dashboard showing queue, pickups and request measurements](docs/screenshots/grafana.png)

*Values are from the demo cluster. Compare pickups and the active queue before and after processing a ticket.*

## 6. Prepare the local release drills

**Optional operator step.** The order demo works without this step. The drills require Argo CD to report a healthy, synced CampusFlow application. Run commands from the repository root against the dedicated development cluster only.

1. Check the local application.

   ```powershell
   kubectl --kubeconfig .local/pulseops-local.yaml --context kind-pulseops-local -n argocd get application campusflow
   ```

   If the status is **Synced** and **Healthy**, skip to [step 7](#7-run-a-failure-drill). If the application is absent after first bootstrap, continue below. For a previously approved revision that needs another sync, use `pnpm gitops:reconcile`.

2. Review the pinned image and rendered development Deployment, then obtain its approval hash.

   ```powershell
   $image = (Get-Content .local/kind-image.txt -Raw).Trim()
   .\.local\helm.exe template campusflow infra/helm/campusflow --namespace campusflow-dev --set-string "image=$image"
   pnpm gitops:candidate
   ```

3. Check the image digest, target namespace and deployment settings. If you approve them, paste the **64-character hash** from the last command when prompted.

   ```powershell
   $approved = Read-Host "Reviewed candidate hash"
   pnpm gitops:approve $approved
   ```

4. After approval succeeds, run `pnpm gitops:reconcile`. Wait for **PASS: live Argo CD revision, approved digest and ingress**. The command checks the Git revision, live image and application readiness. Approval is single-use and creates a commit in a separate local release repository. It does not publish to GitHub.

![Local Argo CD status and candidate command output](docs/screenshots/gitops.png)

*Captured command output from the demo. Always review the hash from your own installation.*

For a changed application image, see the [GitOps build and review procedure](docs/KUBERNETES.md#local-gitops) before approving another revision.

## 7. Run a failure drill

Keep [Operations](http://127.0.0.1:3400) open. Each drill creates a temporary copy of the approved image. Only generated test requests go to that copy. Student and staff traffic stays on the stable service.

1. Run `pnpm drill`. Watch **Release checks** for **PASS** at 5%, 25%, 50% and 100% of test traffic. **BLOCK** means the baseline or evidence was insufficient. Check service health before continuing.
2. Run `pnpm drill:fault`. This deliberately gives the temporary copy an unusable database address. Expect **ABORT** at 5% after five failed candidate requests. The intended result is a rejected candidate and a successful drill.
3. Refresh the journal and expand **Development canary rejected**. Follow **Detected → Acknowledged → Investigating → Mitigating → Resolved → Closed**. The runner stops candidate requests and checks the stable menu three times before closing the incident. If verification fails, investigate the open incident using the [runbook](docs/OPERATIONS.md).
4. Read **Likely cause** and its evidence references. The local rules engine suggests checks and cannot deploy code. Run `pnpm test:operations` immediately after the fault drill to verify the journal, receiver authorization and mobile and desktop layouts.

![Operations showing a rejected canary, the incident timeline and release checks](docs/screenshots/incident.png)

*The rejected candidate and the stable service have separate results. Expand the journal entry to review the recovery evidence.*

This demonstrates an isolated rejection and recovery check. Production traffic shifting, automatic Git rollback and external paging remain outside the local demo.

## 8. Repeat the tests

Run these commands one at a time in the second terminal. Keep Full running and leave ports 3000 and 4000 free for the browser fixtures. Use a test installation. The cluster test creates a student and a completed order, and the drills add journal entries.

| Command | Passing result |
| --- | --- |
| `pnpm run verify` | Prisma generation, lint, TypeScript, Jest and four builds succeed |
| `pnpm test:chart` | Helm checks pass, including rejected namespace and image changes |
| `pnpm test:e2e:lite` | Three Chrome scenarios pass for public pages, workspace actions and accessibility |
| `pnpm test:deploy` | Worker authorization, retries, cancellation and duplicate handling pass |
| `pnpm test:campus` | Isolated checkout, concurrency and cross-process updates pass |
| `pnpm test:cluster` | Network isolation, staff pickup and persistence after reload pass |
| `pnpm test:monitoring` | After a pickup and a 15-second wait, Grafana returns 12 viewer panels and metrics |
| `pnpm test:signals` | Request and trace IDs correlate across logs and traces |
| `pnpm test:load` | All menu checks pass, HTTP failure rate stays below 1% and p95 stays below 500 ms |
| `pnpm test:restore` | Selected row counts match across three isolated PostgreSQL restores. Run while idle |
| `pnpm drill` → `pnpm drill:fault` → `pnpm test:operations` | Healthy stages pass, fault is rejected and the six-event incident is verified |

![Output from the chart, Grafana and operations checks](docs/screenshots/checks.png)

*Captured output from the local verification scripts. Trace IDs change with each run.*

**Recorded results.** The Windows demo passed the workspace and two-browser pickup journeys. One local k6 run completed 196 of 196 menu checks with a 5 ms p95. The restore drill took 8.47 seconds including setup and cleanup. It discards the temporary database and creates no durable backup. These figures describe one local run. A fresh independent machine, production capacity and disaster recovery targets remain unverified.

[Detailed test evidence](TEST_REPORT.md) · [QA matrix](FINAL_QA_REPORT.md) · [Known limitations](KNOWN_ISSUES.md)

## Stop and resume

- Press **Ctrl+C** in the launcher terminal to stop the dashboard forwards it owns. Containers and persistent data remain.
- To stop the additional Compose services, run `pnpm standard:stop`. Shared Lite services and the Kind cluster remain running. If you quit Docker Desktop, other Docker projects on this computer will stop too.
- To resume, start Docker Desktop and run `pnpm run full` in the original folder. Keep the Kind node, volumes and local credentials together. Deleting the node discards its local database and journal. Logs and traces are temporary.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| No verification message | Check the recipient and newest message. Use port 8025 for PulseOps and 8036 for Kubernetes CampusFlow. Links expire after one hour. [Resend workspace verification](http://127.0.0.1:3300/resend-verification) or register the unverified student again. |
| The student turns into the staff user | Use separate browser profiles. Tabs in a shared profile use the same session. |
| Staff cannot see a ticket | Check the counter, ticket number, port 3210 and `.local/kind-staff.txt`. The Compose app on 3200 has different credentials and data. |
| Queue button is missing or disabled | Use port 3300 with an editing role. Expand any active request for the same environment. Cancel it or allow it to expire. |
| Dashboard unavailable | Keep the launcher running. Restart only the missing forward with `pnpm desk` or `pnpm dashboard` in a separate terminal. |
| Trace found but no matching structured log | After a long host sleep, a running pod can timestamp telemetry outside the ten-minute query window. Compare trace time with the current clock. Repeat the check on a fresh replica before relying on these measurements. |
| Unknown cluster or failed isolation probe | Stop the demo. Use the original workspace and [operator recovery checks](docs/OPERATIONS.md). Never bypass the identity or network checks. |
| Ports already in use | Run `pnpm run doctor` and check whether the demo is already running. Keep port 3400 available for Operations. |

## Prebuilt Docker images

[Download the demo bundle and SHA-256 checksum](https://github.com/paradox-prakhar/pulseops-platform/releases/tag/demo-bcc28fdc406b) · [Image source](https://github.com/paradox-prakhar/pulseops-platform/tree/bcc28fdc406b)

The Linux AMD64 archive includes seven application images built from the same source revision. The **Standard** demo uses the web app, API, worker, CampusFlow and two migration images. The seventh image, Operations, needs the monitoring services, credentials and storage in the Full profile. Docker pulls PostgreSQL, Redis, RabbitMQ and Mailpit separately.

Use this path **instead of starting Full** if you want to try Standard without compiling the applications. Clone the repository and install the tools in step 1. From the repository root in PowerShell, choose one image source below.

### Option A · Pull from GitHub Container Registry

The [publication workflow](https://github.com/paradox-prakhar/pulseops-platform/actions/runs/52444964251) pushed and inspected all seven versioned tags. To fetch only CampusFlow, run `docker pull ghcr.io/paradox-prakhar/pulseops-platform:campus-bcc28fdc406b`. To fetch the whole set, run the following loop.

```powershell
$repo = "ghcr.io/paradox-prakhar/pulseops-platform"
foreach ($service in "campus","campus-migrate","control-web","control-api","control-migrate","worker","operations") {
    docker pull "${repo}:${service}-bcc28fdc406b"
    if ($LASTEXITCODE -ne 0) { throw "Could not pull $service" }
}
```

If your registry access is restricted, use the release archive below. Otherwise continue to **Launch Standard**.

### Option B · Import the Docker archive

Save both release assets in your Downloads folder. The archive is a separate build of the same source with the same local tag names. Verify its checksum before importing it.

```powershell
$bundle = Join-Path $HOME "Downloads/pulseops-linux-amd64.tar"
$expected = (Get-Content "$bundle.sha256" -Raw).Split(" ")[0]
if ((Get-FileHash $bundle -Algorithm SHA256).Hash -ne $expected) { throw "Checksum mismatch" }
docker load --input $bundle
docker image ls ghcr.io/paradox-prakhar/pulseops-platform
```

### Launch Standard

Prepare the local credentials, then start the images using the included Compose overrides. The setup commands preserve existing credentials.

```powershell
pnpm run setup
node scripts/campus.mjs setup
node scripts/standard.mjs setup
docker compose --env-file .local/campus.env -f compose.campus.yaml -f infra/images/campus.yaml --profile standard up -d --no-build --wait
docker compose --env-file .env --env-file .local/worker.env -f compose.yaml -f compose.standard.yaml -f infra/images/control.yaml --profile standard up -d --no-build --wait
```

Open [PulseOps](http://127.0.0.1:3300) and [Compose CampusFlow](http://127.0.0.1:3200). For student verification use [port 8026](http://127.0.0.1:8026) and for staff access use `.local/campus-staff.txt`. Follow the [Compose walkthrough](docs/CAMPUSFLOW.md). Stop Standard with `pnpm standard:stop`. For Kubernetes, Grafana and recovery drills, use [Full](#1-start-the-demo) instead.

## Smaller profiles

After `pnpm run setup`, choose one profile instead of Full if you only need part of the application.

| Profile | Start | Open |
| --- | --- | --- |
| Lite | `pnpm dev:lite` | [Workspace](http://127.0.0.1:3000) and [inbox](http://127.0.0.1:8025). API on 4000 |
| Standard | `pnpm standard:up` | [Workspace](http://127.0.0.1:3300), worker and [Compose CampusFlow](http://127.0.0.1:3200) |
| CampusFlow alone | `pnpm campus:container` | [Storefront](http://127.0.0.1:3200), [inbox](http://127.0.0.1:8026) and `.local/campus-staff.txt` |
| Native Windows fallback | `pnpm dev:windows` | [Workspace](http://127.0.0.1:3000) with separate local PostgreSQL and file mail in `.local/mail` |

Lite and Standard share control data. The Windows fallback uses separate storage. Stop Lite with Ctrl+C and `pnpm infra:down` when no other profile needs those services. Stop native PostgreSQL with `pnpm db:stop`.

## More documentation

[Quick guide](QUICKSTART.md) · [Architecture](ARCHITECTURE.md) · [Configuration](docs/ENVIRONMENT_VARIABLES.md) · [API](docs/API.md) · [CampusFlow](docs/CAMPUSFLOW.md) · [Kubernetes and GitOps](docs/KUBERNETES.md) · [Operations](docs/OPERATIONS.md) · [Security](SECURITY.md) · [Optional cloud templates](docs/CLOUD.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) · [Progress](PROGRESS.md)
