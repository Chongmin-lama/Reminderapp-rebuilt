# CareCheck backend

Node.js, Express 5, Mongoose, and MongoDB backend for the CareCheck mobile app.

## Start locally

MongoDB must be running first.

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
