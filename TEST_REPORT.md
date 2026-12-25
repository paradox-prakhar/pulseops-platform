# Test evidence for the first checkpoint

Windows 11 x64, Node 24.16.0, pnpm 12.18.0, Chrome and PostgreSQL 18.7. The detailed matrix is in FINAL_QA_REPORT.md.

- pnpm install --frozen-lockfile and bootstrap succeeded. pnpm run doctor reported Docker missing.
- pnpm run verify passed generation, lint, API and web type checks, all 5 Jest cases and both builds. Jest uses Node's experimental VM module flag.
- pnpm test:integration passed against an isolated, freshly migrated database, including real owner, admin, developer and viewer requests. Assertions cover missing origin and header rejection, wrong password at verification, single use, unverified login, invitations, cross-tenant denial, scoped updates, duplicate environments, permission enforcement, transactional audit, idle timeout, absolute lifetime and password reset revocation.
- pnpm test:e2e runs the two Chrome scenarios against production builds and an isolated local database. The final run via node scripts/integration.mjs --browser passed both in 5.8 seconds. Screenshots in .local/home-1440.png, .local/home-390.png and .local/projects.png are generated locally with test accounts.
- The idle-expiry regression initially returned HTTP 200 after 31 minutes. The test exposed a 5.5 hour discrepancy in a timestamp written via Prisma. Migration 0002_utc and an explicit UTC connection setting corrected the lifetime calculation. The test now verifies a 12-hour expiration and a 401 after 31 idle minutes.
- The browser workflow initially selected a hidden duplicate project link. Scoping the assertion fixed it. Adding a second environment also exposed a lost edit after page reload. Refreshing the project query in place fixed it. The final test checks both the input and the saved name.
- The Windows development launcher applied both migrations and reported no pending changes at startup. The home, register, demo and documentation pages responded with 200 in Chrome and the readiness probe returned ready. No JavaScript or console errors were reported in that smoke check.
