# Local QA report

The Windows control plane, CampusFlow and Standard Compose passed the local gates through phase 10. The full phase 18 gate remains open.

| Check                                                  | Expected                                                    | Observed evidence                                                                   | Result  |
| ------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------- |
| Frozen install                                         | Reproduce dependencies                                      | Lockfile accepted by pnpm 12.18                                                     | Pass    |
| Static and build                                       | No lint or type failures, both builds complete              | verify passed, builds and checks repeated after frontend changes                    | Pass    |
| PostgreSQL restart                                     | Preserve migration history                                  | Both migration names queried after restart, no migrations pending at next launch    | Pass    |
| Role policy                                            | Four roles and default denial                               | Jest 5 of 5                                                                         | Pass    |
| CampusFlow                                             | Student ordering and staff pickup                           | Two browser sessions, history, real mail, duplicate and distinct concurrent orders  | Pass    |
| Standard                                               | Non-root images, restart and persistence                    | Web, API, worker and CampusFlow UID, proxy, database and session checks             | Pass    |
| DeployShield                                           | Durable requests and isolated worker                        | Exclusive requests, cancellation, redelivery, retries and dead letters              | Pass    |
| Kubernetes                                             | Live authorized workload                                    | Kind, Helm, restricted agent, data isolation, policy and Chrome pickup passed       | Pass    |
| Local GitOps                                           | Reconcile approved revision                                 | Argo CD Synced and Healthy, replay rejected, recovery annotation restored           | Pass    |
| External delivery                                      | Connected build, signing and release                        | Workflow definitions only. No dispatch or publishing                                | Open    |
| Observability | Correlated local signals | 12 Grafana panels and matching Loki and Tempo evidence | Pass |
| Canary rehearsal | Healthy and faulty candidates | Four passing stages and first-stage rejection with three stable probes | Pass |
| Operations | Authenticated alerts and readable evidence | Persistent timeline, six events, 360/1440 px Chrome and negative auth | Pass |
| Recovery and load | Local smoke checks | Three database restores and two k6 clients. Scheduled backup and RPO remain open | Partial |
| Optional AWS | Static checks only | Terraform validation, Trivy configuration checks and Ansible syntax passed | Partial |
| Identity and isolation                                 | Reject expired sessions, replay and unauthorized operations | scripts/integration.mjs passed, including foreign project edit returning 404        | Pass    |
| Project lifecycle                                      | Store, edit, add environments and delete with audit         | API workflow passed, UI retained project across reload                              | Pass    |
| Browser journey                                        | Verify, sign in, onboard, manage a project and reset        | Playwright 3 of 3, including keyboard search, invite revocation and mobile sign-out | Pass    |
| Landing widths                                         | No horizontal page overflow                                 | 360, 390, 768, 1024, 1440 and 1920 px in Chrome                                     | Pass    |
| Development server                                     | Pages and dependency probe respond                          | Four public pages returned 200 and API returned ready                               | Pass    |
| Compose Lite                                           | Services start, retained data matches                       | All healthy, records checked before and after restart                               | Pass    |
| Redis outage                                           | API remains live and recovers readiness                     | Ready 200 → 503 → 200, live 200 throughout                                          | Pass    |
| Membership and realtime                                | Deny stale sessions and unauthorized subscriptions          | Native and Lite integration workflows passed, including reconnect                   | Pass    |
| Public accessibility                                   | Check WCAG A/AA rules and reduced motion                    | Six public pages with no automated violations in Chrome                             | Pass    |
| Independent clean installation, Linux and full accessibility | Target-specific checks | Existing Windows deployment verified. Separate host and manual testing remain | Open |

Repeat the commands in README.md. Use a local Docker host for the Lite tests. See KNOWN_ISSUES.md for current limits.
