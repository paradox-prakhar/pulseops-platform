# Local configuration

Standard reads `.local/worker.env` for the dedicated delivery role. The broker uses RABBITMQ_PASSWORD from `.env`. Standard maps 3300 and 4300 to the control web and API. Use the Standard launcher to load both files.

CampusFlow reads `.local/campus.env`. CAMPUS_ADMIN_PASSWORD belongs to migration and database services, CAMPUS_DB_PASSWORD to the workload role. COMMONS_PASSWORD and LIBRARY_PASSWORD seed counter accounts on first migration. The browser receives none of these variables. CAMPUS_DB_HOST, CAMPUS_SMTP, CAMPUS_BIND and CAMPUS_PUBLIC select the application runtime. See [CampusFlow](CAMPUSFLOW.md).

Keep the generated .env file private. Setup reads .env.example and fills new secrets with 32 random bytes each. Existing files are preserved. Neither profile needs an external API key.

| Name                                                                              | Purpose                                 | Required             | Source or default                          | Classification     |
| --------------------------------------------------------------------------------- | --------------------------------------- | -------------------- | ------------------------------------------ | ------------------ |
| WEB_ORIGIN                                                                        | Browser write allowlist and email links | Yes                  | http://127.0.0.1:3000                      | Public             |
| PROFILE                                                                           | Session and mail selection              | Yes                  | Launcher sets windows or lite              | Internal           |
| POSTGRES_PASSWORD                                                                 | Local database login                    | Yes                  | Bootstrap, 64 hex characters               | Secret             |
| DATABASE_URL                                                                      | Prisma connection                       | Yes at runtime       | Launcher derives from profile and password | Secret             |
| SESSION_SECRET                                                                    | Token HMAC key                          | Yes                  | Bootstrap                                  | Secret             |
| REDIS_PASSWORD                                                                    | Lite session storage                    | Validated at startup | Bootstrap                                  | Secret             |
| MAIL_DIR                                                                          | Local inbox location                    | Yes                  | Launcher derives .local/mail               | Sensitive contents |
| ENCRYPTION_KEY, RABBITMQ_PASSWORD                                                 | Reserved for later phases               | No                   | Bootstrap                                  | Secret             |
| GITHUB_APP_ID, REGISTRY_URL, OTEL_EXPORTER_OTLP_ENDPOINT, AI_PROVIDER, AWS_REGION | Reserved integrations                   | No                   | Empty                                      | Internal           |
| NOTIFICATION_WEBHOOK                                                              | Reserved notification provider          | No                   | Empty                                      | Secret             |

The API listens on 127.0.0.1:4000. The Next proxy on port 3000 forwards API and health requests. A direct Prisma command uses DATABASE_URL when explicitly set, otherwise the Compose port on both Windows and Linux. The development launcher always selects the matching local port.
