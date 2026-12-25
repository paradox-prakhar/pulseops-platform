# Current limitations

- Docker and Docker Compose were absent. Lite, Redis TTL and Mailpit delivery have not been exercised. Linux startup is also untested. Windows x64 uses a private PostgreSQL process, database sessions and file-based mail. The binary distribution package carries a beta tag.
- Use the numeric loopback URL in README.md. The local origin check rejects other hosts. Local email files contain temporary links. Keep them and the generated .env and database out of shared sync and backups. The original workspace path is under OneDrive.
- Configuring a project or an environment does not launch a workload. The live demo is limited to current API and database measurements. It uses periodic requests. No deployments or incident history are simulated.
- Member administration, advanced session controls, policy hardening, real-time events and full accessibility checks remain open. See SECURITY.md and TASKS.md.
- The test runner expects ports 3000 and 4000 to be available and Chrome on Windows. Stop the development launcher before running integration or browser checks.
