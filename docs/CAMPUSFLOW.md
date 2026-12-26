# CampusFlow local guide

For the separate Kubernetes instance use the [cluster guide](KUBERNETES.md). The Compose commands below refer to the independent application on 3200. Integration tests also use a second server at 3202 and metrics port 9467 to verify delivery across processes. The HTTP counter and duration histogram use method and status labels. Request IDs appear in response headers and structured mutation logs.

Use Docker Desktop in Linux mode. Run from the repository root on a trusted development machine. No external account is needed.

```powershell
pnpm run setup
pnpm campus:container
```

The container serves the exported Next storefront and Nest API at [CampusFlow](http://127.0.0.1:3200). Use the numeric host for origin checks and links. Docker publishes only loopback ports. CampusFlow has a dedicated Compose project, network, PostgreSQL volume and Mailpit. It has no access to the PulseOps database credentials.

## Order and collect

1. Open **Sign in** and choose **Create student account**. Use a development email and a unique password of 12–128 characters. Follow the newest verification link in [Campus Mailpit](http://127.0.0.1:8026) and confirm your password. Links expire after one hour. To replace an expired link for an unverified address, register again.
2. Sign in, pick The Commons or Library Café, filter the menu, and add dishes. Select **Place order**. Payment is due at pickup. Students can cancel a pending ticket under **My orders**.
3. Open another browser profile or private window. Sign in as `commons@campus.test` or `library@campus.test` with the corresponding generated password in `.local/campus-staff.txt`. Staff can only work at their own counter. Open **Manage menu** to change a price, create a dish or mark it sold out.
4. Select **Accept order**, **Start preparation**, **Mark ready** and **Confirm pickup** after collecting payment. Check the student ticket and its history. Staff can also cancel before preparation.

Prices use integer paise. The operating day follows Asia/Kolkata. Daily ticket numbers start at one per counter. A checkout uses one key per unchanged cart, row locks, server-side prices and immutable item snapshots. Tickets are unique by counter and day. Staff see today's orders plus unfinished tickets from previous days. Preparation starts at PREPARING and wait starts at PENDING. Both durations end at READY. Failed checkouts count transaction failures after parsing and authentication. Metrics are available inside the app container at `127.0.0.1:9465/metrics`. Socket.IO sends invalidations, with a ten-second refresh fallback.

## Operations

- `pnpm campus:down` removes the CampusFlow containers while retaining the volume. Preserve `.local/campus.env` with the volume. Passwords seed once. Deleting the credentials will not reset the accounts.
- For host development, stop the app container first and use `pnpm campus:dev`. Rebuild after editing. `pnpm campus:up` starts only the data dependencies and applies the migration.
- `pnpm campus:build` followed by `pnpm test:campus` runs a temporary database, port 3201 and metrics port 9466. The host tests use Chrome. They leave local test emails and screenshots. `pnpm test:campus:restart` briefly restarts the running CampusFlow database and app and checks an authenticated session.
- `docker compose --env-file .local/campus.env -f compose.campus.yaml --profile standard ps` shows state. Replace `ps` with `logs --tail 80 campus` for recent application logs.
- This is local HTTP. Browser cookies on the same host are shared across ports. Use distinct browser profiles for isolation. Development Mailpit captures verification links. Keep all local credentials and mail private.
