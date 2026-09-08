# Careminder — Collaborative Daily Check-in and Reminder Platform

A mobile platform where a caregiver assigns tasks and reminders to someone they
support, sees genuine completion evidence, and is alerted when a task or daily
check-in is missed.

Final Year Project. The `docs/REQUIREMENT_TRACEABILITY.md` file maps every
Investigation Report requirement to its implementation, test and status, and
`docs/VERIFICATION_CHECKLIST.md` walks every acceptance test against the demo
data.

---

## What is here

```
backend/     Node.js + Express + MongoDB REST API
frontend/    React Native (Expo) app for Android and iOS
docs/        Requirement traceability and verification checklist
```

| Layer | Technology |
|---|---|
| Mobile client | React Native 0.81, Expo SDK 54, expo-router, NativeWind 4, TypeScript |
| API | Node.js 22, Express 5, JWT (HS256), bcrypt (12 rounds) |
| Database | MongoDB 7 / Mongoose 8 |
| Notifications | Expo Push (pluggable transport), in-app records, email abstraction |
| Storage | Local filesystem in development, driver interface ready for S3 |
| Reports / exports | server-rendered JSON, PDF (pdfkit) and CSV |

---

## Prerequisites

- **Node.js 18+** (developed on 22)
- **MongoDB** running locally, or a MongoDB Atlas connection string
- **Expo Go** on a phone, or Android Studio / Xcode for an emulator

Starting MongoDB with Docker:

```bash
cd backend/database
docker compose up -d
```

---

## Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Open `.env` and set a real JWT secret. Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

The API refuses to start if the secret is shorter than 32 characters.

Create the collections and indexes, then load the demonstration data:

```bash
npm run db:check     # preview what will be created
npm run db:migrate   # create the collections and their indexes
npm run db:seed      # load fictional demo accounts and 30 days of history
npm run dev          # http://127.0.0.1:5000
```

`npm run db:seed` prints the demo logins when it finishes.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
```

Set `EXPO_PUBLIC_API_URL` for how your device reaches the API:

| Running on | Value |
|---|---|
| Android emulator | `http://10.0.2.2:5000` |
| iOS simulator | `http://127.0.0.1:5000` |
| Physical device | `http://<your-computer-LAN-IP>:5000` |

A physical device needs the backend bound to your network rather than
localhost: set `HOST=0.0.0.0` in `backend/.env`.

```bash
npm run android   # or: npm run ios, npm start
```

---

## Demo accounts

All people are fictional. Created by `npm run db:seed`.

| Role | Login | Password |
|---|---|---|
| Admin | `admin@careminder.local` | `AdminDemo123!` |
| Caregiver (Sarah) | `+15550100001` | `CareTaker123!` |
| Caregiver (Michael) | `+15550100002` | `CareTaker123!` |
| Caregiver (Olivia) | `+15550100003` | `CareTaker123!` |
| Care receiver (Thomas) | `thomas.carter` | `CareReceiver123!` |
| Care receiver (Emily) | `emily.carter` | `CareReceiver123!` |
| Care receiver (Grace) | `grace.reyes` | `CareReceiver123!` |

Caregivers sign in with a phone number, care receivers with a username, and the
admin with an email — three separate login screens for three separate identity
types.

### What the demo data demonstrates

- **Sarah** supports two people, so her dashboard shows a multi-person view.
- **Michael** also supports Thomas, as a *supporter* rather than the owner. He
  can see task status but not completion notes, demonstrating per-flag sharing
  rather than an all-or-nothing connection (research gap 2).
- **Grace's** most recent week declines sharply, so an Activity Alert is open on
  Olivia's dashboard (objective 3).
- **Olivia** cannot reach Thomas's data at all — the API returns 404, not 403,
  so probing cannot confirm another care network exists (acceptance test 21).
- **Thomas's** device has large text, large buttons and high contrast set. Log in
  as Thomas and open Settings to see the toggles change the screen you are on.
- Check-in history contains both private and shared reflections, so the privacy
  rules have real data to enforce (acceptance tests 19 and 20).

---

## Verifying it works

`docs/VERIFICATION_CHECKLIST.md` walks all 24 acceptance tests against the
seeded data, and lists the known limitations honestly.

## Running the tests

```bash
cd backend
npm test              # 170 unit and security tests, no database needed
npm run test:integration   # requires MongoDB running
```

```bash
cd frontend
npx tsc --noEmit      # typecheck
npx expo lint         # lint
```

TypeScript and lint are clean: `tsc` exits 0 and lint reports no errors.

---

## Background monitoring

Missed check-ins and missed tasks are detected by a scheduler that starts with
the API. To trigger a pass immediately — useful when demonstrating the alert
flow rather than waiting for a tick:

```bash
cd backend
npm run jobs:run-once
```

---

## API structure

All routes are under `/api/v1`. Every route except login and registration
requires a bearer token, a role check, and a resource-ownership check.

| Group | Purpose |
|---|---|
| `/auth` | Login (three roles), logout, current user, password change |
| `/users` | Admin-only user directory |
| `/care-connections` | Create care receivers, manage permissions, pause or revoke |
| `/tasks` | Tasks, dated occurrences, completion, snooze, voice reminders |
| `/check-ins` | Daily check-in, history, status summary, schedule |
| `/notifications` | Inbox, unread count, mark read |
| `/files` | Uploads and permission-scoped downloads |
| `/dashboard` | Caregiver dashboard and care receiver home |
| `/devices` | Device registration, push tokens, accessibility settings |
| `/reports` | Daily, weekly, monthly and custom reports; PDF and CSV export |
| `/admin` | System dashboard, user directory, audit log, delivery health |
| `/support` | Submit and track help requests |

Error responses share one envelope:

```json
{ "error": { "code": "PERMISSION_NOT_GRANTED", "message": "…", "requestId": "…" } }
```

### Reports and exports

```
GET /api/v1/reports?period=weekly                      JSON
GET /api/v1/reports?period=weekly&format=pdf           PDF download
GET /api/v1/reports?period=monthly&format=csv          CSV download
GET /api/v1/reports?period=custom&fromLocalDate=...&toLocalDate=...
```

All three formats render from one report object, so the numbers cannot
disagree. Every export is labelled as an activity record and not a medical
assessment. Private reflections are never included in a report in any format.

---

## What is implemented

The project is a complete local MVP with an end-to-end working loop:

- **Authentication and roles** — registration, login, logout, Google-ready OAuth
  seam, forced password change for Secondary users on a temporary password, and
  role-based access control (`admin` / `primary` / `secondary`).
- **Care connections** — create a care receiver, manage per-flag sharing
  permissions, supporter vs. owner roles, pause or revoke, credential reset.
- **Tasks and reminders** — recurring tasks with a timezone-correct engine,
  dated occurrences, completion with optional image and note, snooze, and voice
  reminders.
- **Daily check-in** — mood / energy / sleep / stress / activity answers plus an
  optional private or shared reflection, with streaks and 30-day history.
- **Monitoring and alerts** — the scheduler detects missed tasks and missed
  check-ins and raises rule-based activity alerts with a mandatory
  not-medical-advice disclaimer.
- **Dashboards** — caregiver overview computed from stored records, and a
  deliberately minimal care-receiver home screen.
- **Reports and exports** — JSON, PDF and CSV for daily, weekly, monthly and
  custom ranges; spreadsheet-formula-injection neutralised in CSV.
- **Admin module** — system dashboard, searchable user directory, account
  status changes, audit log, notification delivery health.
- **Files and voice reminders** — uploads identified by magic bytes, permission
  scoped downloads, and 30-second voice-note recording via expo-audio.
- **Accessibility** — type scale, touch targets and high contrast persisted per
  device and actually applied to every Secondary screen.
- **Frontend** — 76 screens across admin, primary and secondary; the
  framework, all tab flows and the acceptance-test-critical screens are wired
  to the real API.

---

## Security notes

- Passwords are bcrypt-hashed at 12 rounds and never returned by any endpoint.
- A password change bumps `credentialVersion`, which retires every token issued
  before it.
- Suspended accounts lose access immediately, not at token expiry.
- Uploads are identified by magic bytes, not the declared Content-Type. Client
  filenames are discarded; storage keys are server-generated and validated
  against path traversal.
- Audit logs store an HMAC of the IP, never the raw address, and metadata is
  scrubbed of reflections, notes, passwords and tokens.
- Notification previews never contain private reflections, completion notes, or
  medication names.
- An Admin manages the system and the care: admin queries return counts and
  account metadata only, never reflection text, completion notes or notification
  bodies.

**Never commit `.env`.** If a secret is ever exposed, rotate it: regenerate the
JWT secret and change the database password.

---

## Known limitations

| Area | Status |
|---|---|
| Real-time sync | Polling and pull-to-refresh, not WebSockets |
| Push notifications | Requires an Expo project ID and a physical device; in-app notifications work regardless |
| Email notifications | Interface exists; an SMTP provider must be configured, failures are recorded honestly |
| Offline | Completions and check-ins are replay-safe via `clientMutationId`, but there is no offline write queue |
| S3 storage | Driver interface is in place; only the local driver is implemented |
| Editing system settings / notification templates from the admin app | Read-only; the screens say so |
| Screens still presentational | A number of help, profile and settings detail views. None block the acceptance tests. |

---

## Deployment direction

The application runs entirely locally with no cloud dependency. The architecture
keeps the AWS path open:

| Concern | Local | AWS target |
|---|---|---|
| API | `npm run dev` | EC2 or ECS behind a load balancer |
| Database | local mongod | MongoDB Atlas (`MONGODB_URI`) |
| Files | `backend/uploads` | S3 (`STORAGE_DRIVER=s3`) |
| Logs | stdout | CloudWatch |
| Jobs | in-process scheduler | EventBridge invoking `jobs:run-once` |

The API is stateless apart from the scheduler, so horizontal scaling requires
only moving the jobs to a single scheduled invoker.

---

## Project status

The local MVP is complete: authentication, care connections, tasks and
occurrences, check-ins, monitoring, notifications, files, dashboards, reports
and exports, the admin module and accessibility are implemented and tested
(170 backend unit/security tests pass, frontend typecheck and lint are clean).

See `CHANGELOG-REBUILD.md` for the phase-by-phase rebuild log.

**This is an academic prototype. It is not a medical device, provides no
diagnosis or clinical advice, and makes no claim of HIPAA or GDPR
certification.**
