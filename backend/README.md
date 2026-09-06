# CareCheck backend

Node.js, Express 5, Mongoose, and MongoDB backend for the CareCheck mobile app.

## Start locally

MongoDB must be running first. From `D:\Sem-6\fyp`:

```powershell
docker compose -f backend/database/docker-compose.yml up -d
Copy-Item backend/.env.example backend/.env
npm.cmd --prefix backend install
npm.cmd --prefix backend run db:migrate
npm.cmd --prefix backend run db:audit-users
npm.cmd --prefix backend start
```

The API starts at `http://127.0.0.1:5000`. Check it with:

```text
GET http://localhost:5000/health
```

## User CRUD routes

| Method   | Route                   | Purpose                                        |
| -------- | ----------------------- | ---------------------------------------------- |
| `POST`   | `/api/v1/users/primary` | Create a Primary User                          |
| `GET`    | `/api/v1/users`         | List, search, filter, sort, and paginate users |
| `GET`    | `/api/v1/users/:userId` | Get one user                                   |
| `PATCH`  | `/api/v1/users/:userId` | Update approved profile fields                 |
| `DELETE` | `/api/v1/users/:userId` | Soft-delete a user and revoke sessions/devices |

Primary creation example:

```json
{
  "fullName": "Asha Shrestha",
  "phone": "+9779812345678",
  "email": "asha@example.com",
  "password": "Carecheck123",
  "timezone": "Asia/Kathmandu"
}
```

`timezone` defaults to `DEFAULT_TIMEZONE` when omitted. Phone numbers use E.164
format when supplied. Primary registration requires an email address and sends
a Nodemailer SMTP verification code; the account stays pending until the code
is verified. Phone is optional at signup and can be added later in Personal
Information. Passwords require at least eight characters with a letter and a number.
Passwords are hashed with bcrypt and never returned by the API.

List query parameters are `page`, `limit`, `q`, `role`, `status`, `sortBy`,
`sortOrder`, and `includeDeleted`. Deleted users are hidden by default.

The optional `version` field on `PATCH` enables optimistic-concurrency checks.
Role, status, password hashes, creator ownership, and deletion metadata cannot be
changed through the generic update route.

## Current security boundary

This is the first local backend slice. User CRUD is fail-closed unless
`ENABLE_LOCAL_USER_CRUD=true`, and that flag is rejected in production. The
default host is `127.0.0.1`, so the unauthenticated development API is not
exposed to the LAN. JWT authentication, role checks, and ownership middleware
are the next security layer.

Secondary creation is intentionally not a plain User insert. The next
user-management endpoint will authenticate the Primary and create the Secondary
User, `careRelationship`, and `checkInSchedule` as one recoverable workflow.

`DELETE` starts the soft-deletion lifecycle, revokes sessions, devices and care
relationships, archives relationship tasks, cancels pending occurrences, and
disables affected schedules. Physical data/file purging remains a later
retention job and is scheduled with `purgeAt`.

## Tests

From `D:\Sem-6\fyp`:

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix backend run test:integration
npm.cmd --prefix backend run test:all
```

The integration test creates a uniquely named temporary MongoDB database,
exercises the full CRUD lifecycle, verifies password hashing, then deletes only
that temporary database.

`db:audit-users` is read-only. It checks existing User documents against the
current role, identifier, timezone, status, and date-of-birth rules without
printing personal information.
