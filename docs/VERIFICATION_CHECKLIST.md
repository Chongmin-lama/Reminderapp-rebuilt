# Verification checklist

Run this on your machine to confirm the system works end to end. It maps to the
24 acceptance tests in the brief.

MongoDB is required and was not available in the environment where this was
built, so the integration tests and the live flows below have **not** been
executed against a real database. Everything else — 169 unit and security
tests, TypeScript, lint — passes.

---

## 1. Start it

```bash
cd backend
npm install
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
# paste that into JWT_ACCESS_SECRET in .env

npm run db:migrate    # expect: 16 collections ready
npm run db:seed       # expect: demo accounts printed
npm test              # expect: 169 pass, 0 fail
npm run dev           # expect: listening on 127.0.0.1:5000
```

```bash
cd frontend
npm install
cp .env.example .env.local   # set EXPO_PUBLIC_API_URL for your device
npx tsc --noEmit             # expect: no output
npm run android              # or: npm run ios
```

**If the app cannot reach the API:** an Android emulator needs
`http://10.0.2.2:5000`; a physical device needs your machine's LAN IP *and*
`HOST=0.0.0.0` in `backend/.env`.

---

## 2. Walk the acceptance tests

Log in as **Sarah** (`+15550100001` / `CareTaker123!`) unless stated.

| # | Test | Do this | Expect |
|---|---|---|---|
| 1 | Primary registers | Register a new caregiver | Account created, redirected to login |
| 2 | Primary logs in | Log in as Sarah | Dashboard with 2 care receivers |
| 3 | Primary creates Secondary | People → Add → fill in → create | Handover screen with username + temp password |
| 4 | Secondary logs in | Log out, log in as `thomas.carter` / `CareReceiver123!` | Home screen showing next task |
| 5 | Primary creates task | Dashboard → Assign a new task | Task created; occurrences generated |
| 6 | Secondary sees task | As Thomas, Tasks tab | The new task appears under "To do now" or "Later" |
| 7 | Secondary completes task | Tap task → Mark as done | Confirmation, task shows "Finished" |
| 8 | Primary sees completion | As Sarah, pull to refresh dashboard | Completed count increased; Tasks tab shows time + on-time/late |
| 9 | Secondary misses task | Create a task with a past time, then `npm run jobs:run-once` | Task state becomes `missed` |
| 10 | Primary gets missed-task alert | Sarah → Notifications | "Thomas missed a task" |
| 11 | Secondary completes check-in | As Thomas, Check-in tab, answer all five | Success screen |
| 12 | Primary sees check-in status | Sarah → tap a person → Daily check-in | Today's answers, streak, 30-day misses |
| 13 | Secondary misses check-in | Set check-in time to earlier today, run `npm run jobs:run-once` | Check-in state becomes `missed` |
| 14 | Primary gets missed check-in alert | Sarah → Notifications | "Thomas has not checked in" |
| 15 | Primary views report | Sarah → Reports tab | Real figures for 7 and 30 days |
| 16 | Primary exports PDF | Reports → Export as PDF | Share sheet with a real PDF |
| 17 | Primary exports CSV | Reports → Export as CSV | Share sheet with a real CSV |
| 18 | Secondary changes privacy | As Thomas, Profile → What I share → toggle "Notes I add to a task" off | Saves; as Sarah the note now shows "not shared with you" |
| 19 | Private reflection hidden | As Thomas, check in with a note set to "Only me". As Sarah, view the check-in | "Thomas wrote a note today and kept it private" |
| 20 | Admin cannot read reflection | Log in as `admin@careminder.local` / `AdminDemo123!` | No screen anywhere exposes reflection text |
| 21 | No cross-user access | Log in as Olivia (`+15550100003`) | Only Grace appears; Thomas is unreachable |
| 22 | Suspended user cannot log in | Admin → Users → a caregiver → Suspend. Try logging in as them | Rejected; an existing session is also ended |
| 23 | Notification failure logged | Admin → Delivery status | Failed pushes listed with a failure code |
| 24 | Accessibility affects UI | As Thomas, Settings → toggle "Bigger text" and "Strong colours" | The screen you are on visibly changes |

---

## 3. Things worth showing a supervisor

- **Grace's dashboard** (log in as Olivia): her recent week declined, so an
  Activity Alert is open. Note that the alert always renders its disclaimer.
- **Michael** (`+15550100002`) also supports Thomas, as a *supporter* rather than
  owner. He can see task status but not completion notes — per-flag sharing,
  not an all-or-nothing connection. This is research gap 2.
- **`npm run jobs:run-once`** triggers a monitoring pass immediately rather than
  waiting for the scheduler tick.

---

## 4. Known limitations

Be upfront about these rather than being caught by them.

| Area | Status |
|---|---|
| Real-time sync | Polling and pull-to-refresh, not WebSockets |
| Push notifications | Requires an Expo project ID and a physical device; in-app notifications work regardless |
| Email notifications | Interface exists; no SMTP provider configured, and failures are recorded honestly |
| Offline | Completions and check-ins are replay-safe via `clientMutationId`, but there is no offline write queue |
| S3 storage | Driver interface is in place; only the local driver is implemented |
| Editing system settings / notification templates from the admin app | Read-only; the screens say so |
| Screens still presentational | Around 40 of 74 — mostly help, profile and settings detail views. None block the acceptance tests. |

**This is an academic prototype. It is not a medical device, provides no
diagnosis or clinical advice, and makes no claim of HIPAA or GDPR
certification.**
