# Current limitations

- This checkpoint runs on Windows x64 using Linux containers through Docker Desktop and WSL 2. The Linux host setup scripts have not been exercised. The optional native Windows PostgreSQL distribution package carries a beta tag.
- Lite is the default and uses a different database from the Windows fallback. The transfer was a single snapshot. Log in again after verifying your address. Password and verification links expire. Use /resend-verification for a fresh link. Captured development and test emails are visible in Mailpit to anyone with local access.
- Use 127.0.0.1 as documented. Secrets, local mail and native database files are Git-ignored. OneDrive may still sync them. Use development data only. Do not expose this stack publicly.
- The project screen records configuration only. CampusFlow, deployment orchestration, telemetry history and automated incident recovery are future phases. Socket events invalidate local queries and clients fetch current state after reconnect. There is no replayable infrastructure event stream yet.
- Setup drafts and theme use this browser's local storage. The automated accessibility pass covers six public pages. Full manual assistive technology testing, MFA and production policy hardening remain outstanding.
- The API integration runner uses port 4100. Browser checks require ports 3000 and 4000 free, a built frontend and Chrome on Windows. Run the Redis outage drill only when interruption of the local Lite session store is acceptable.
