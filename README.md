# Careminder — Collaborative Daily Check-in and Reminder Platform

## What is here

```
backend/     Node.js + Express + MongoDB REST API
frontend/    React Native (Expo) app for Android and iOS
docs/        Requirement traceability and verification checklist
```

| Layer | Technology |
|---|---|
| Mobile client | React Native 0.86, Expo SDK 57, expo-router, NativeWind 4, TypeScript |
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

