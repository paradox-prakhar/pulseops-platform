# QA report for the first local checkpoint

This report covers the Windows control plane. The full phase 18 gate remains open.

| Check | Expected | Observed evidence | Result |
| --- | --- | --- | --- |
| Frozen install | Reproduce dependencies | Lockfile accepted by pnpm 12.18 | Pass |
| Static and build | No lint or type failures, both builds complete | verify passed, builds and checks repeated after frontend changes | Pass |
| PostgreSQL restart | Preserve migration history | Both migration names queried after restart, no migrations pending at next launch | Pass |
| Role policy | Four roles and default denial | Jest 5 of 5 | Pass |
| Identity and isolation | Reject expired sessions, replay and unauthorized operations | scripts/integration.mjs passed, including foreign project edit returning 404 | Pass |
| Project lifecycle | Store, edit, add environments and delete with audit | API workflow passed, UI retained project across reload | Pass |
| Browser journey | Verify, sign in, onboard, manage a project and reset | Playwright 2 of 2, including keyboard search and mobile sign-out | Pass |
| Landing widths | No horizontal page overflow | 360, 390, 768, 1024, 1440 and 1920 px in Chrome | Pass |
| Development server | Pages and dependency probe respond | Four public pages returned 200 and API returned ready | Pass |
| Compose Lite | PostgreSQL, Redis and Mailpit start and persist | Docker unavailable on host | Blocked |
| Linux, full accessibility, performance, restore drills | Independent target-specific checks | Future verification required | Open |

Repeat the commands in README.md. Use a Docker host for the next validation. See KNOWN_ISSUES.md for current limits.
