# Local development boundary

This build is for a trusted single-user development host. Never expose it to a network or use real production credentials. Local inbox access grants access to links. Windows file mail and Mailpit are development transports. Any other process on the machine with file access could read them.

The API checks the browser origin and a custom JSON request header for mutations. Passwords use Node Argon2id with separate random salts. Opaque cookie values and link tokens are HMACed in PostgreSQL. The local HTTP cookie uses HttpOnly and SameSite Strict. Reset revokes sessions. Session metadata enforces a 30-minute idle limit and 12-hour absolute limit. Database connections use UTC.

Permission checks use authenticated membership. All members can read their organization's projects. Developers may also create and edit. Owners and admins can delete, invite and read the audit log. Only an owner can invite an admin. There is no endpoint for assigning ownership or deleting the last owner. Audit writes accompany the associated database changes. Application routes expose no audit edits.

Before public deployment, use TLS and Secure cookies, harden CSP, separate database roles, enforce row-level policies, move rate limits to shared storage, add email delivery retries and expire local mail. Review access controls, session rotation, keys, logging and backup restoration. These items remain open.
