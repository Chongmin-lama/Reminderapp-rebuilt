# Local MongoDB setup

The database runs in Docker, while the setup script runs with Node.js on the
Windows host. MongoDB is published only on `127.0.0.1`, so it is not exposed to
other devices on the network.

## First-time setup

From `D:\Sem-6\fyp`:

```powershell
docker compose -f backend/database/docker-compose.yml up -d
npm.cmd --prefix backend install
npm.cmd --prefix backend run db:check
npm.cmd --prefix backend run db:migrate
npm.cmd --prefix backend run db:check
npm.cmd --prefix backend run db:audit-users
```

`db:check` is read-only. It reports missing collections and index
differences without changing MongoDB.

`db:migrate` creates missing collections, adds declared indexes, and seeds the one
global `systemSettings` document. It never drops undeclared indexes.

`db:audit-users` is read-only and reports counts of existing User documents that
do not satisfy the current role-specific validation rules.

## Schema documentation

- `docs/DATABASE_SCHEMA.txt` is the detailed MongoDB schema.
- `docs/DATABASE_ERD_CROWS_FOOT.png` is the relationship-focused ERD.
- `docs/DATABASE_ERD.png` is the full database structure diagram.

## Database contents

The initializer creates the 15 collections defined in
`backend/database/docs/DATABASE_SCHEMA.txt`:

1. `users`
2. `careRelationships`
3. `tasks`
4. `taskOccurrences`
5. `checkInSchedules`
6. `checkIns`
7. `devices`
8. `authSessions`
9. `notifications`
10. `mediaAssets`
11. `otpRecords`
12. `reportExports`
13. `supportTickets`
14. `auditLogs`
15. `systemSettings`

## Important behavior

- Mongoose validation applies when the future backend writes through these
  models. The setup does not install MongoDB `$jsonSchema` validators.
- ObjectId references are logical relationships, not SQL foreign keys. The
  backend must verify referenced users, roles, relationship status, ownership,
  and permissions.
- TTL indexes remove expired sessions, notifications, OTP records, report jobs,
  and eligible audit records asynchronously.
- Expiring a `reportExports` record does not delete its physical PDF/CSV file;
  a later cleanup job must remove both the file and its media record.
