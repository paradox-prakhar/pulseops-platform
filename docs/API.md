# Local API

Use `http://127.0.0.1:3000/api/v1`. Browser mutations require the matching Origin, `X-PulseOps: 1` and JSON, including an empty object for deletes. Clients retain the HttpOnly cookie. Errors include a message. The response header X-Request-Id links requests to structured logs.

| Method        | Path                                 | Data or result                                               |
| ------------- | ------------------------------------ | ------------------------------------------------------------ |
| POST          | /register, /login                    | email, password                                              |
| POST | /resend-verification | email. Replaces the pending verification link |
| POST | /reauth | password. Rotates the active session and refreshes authentication time |
| GET, DELETE | /orgs/:org/invitations | list invitations or revoke by email |
| PATCH | /orgs/:org/team/:id | role of OWNER, ADMIN, DEVELOPER, VIEWER or REMOVE. Changes revoke affected sessions |
| PATCH | /orgs/:org/projects/:id/environments/:environmentId | rename within a project |
| POST          | /verify-email, /reset-password       | token, password                                              |
| POST          | /forgot-password                     | email                                                        |
| GET           | /me, /sessions                       | profile and memberships, or current session list             |
| DELETE        | /sessions/:id                        | revoke one of your sessions                                  |
| POST          | /logout                              | optional boolean all                                         |
| POST          | /orgs                                | name                                                         |
| GET           | /orgs/:org/team, /orgs/:org/audit    | members or 100 most recent events                            |
| POST          | /orgs/:org/invite                    | email, role                                                  |
| POST          | /orgs/accept                         | token                                                        |
| GET, POST     | /orgs/:org/projects                  | list or create with name, description, environment           |
| PATCH, DELETE | /orgs/:org/projects/:id              | edit name and description or remove project and environments |
| POST          | /orgs/:org/projects/:id/environments | name from Development, Staging or Production                 |

Outside the API prefix, GET /health/live checks the process. GET /health/ready checks a PostgreSQL query and Redis ping in Lite. It returns 503 if those checks fail. It does not check SMTP.

Socket.IO runs at port 4000 using WebSocket transport. The browser supplies the session cookie and an orgId in the handshake. On workspace.changed or reconnect, clients refresh authorized queries through REST. Periodic project polling remains available while disconnected.
