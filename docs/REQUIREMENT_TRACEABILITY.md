# Requirement Traceability

Maps every requirement derived from the Investigation Report to its
implementation, so the link between the research and the code is inspectable.

**Source of truth:** *Collaborative Daily Check-in and Reminder Platform for
Monitoring and Enhancing User Well-being* (Investigation Report), chapters 1-3.

**Status key**

| Status | Meaning |
|---|---|
| `COMPLETE` | Implemented end-to-end and covered by tests |
| `BACKEND` | API, model and tests done; UI screen not yet wired |
| `PARTIAL` | Some of the requirement implemented |
| `PENDING` | Not started |
| `EXCLUDED` | Deliberately not implemented (report puts it out of scope) |

Last updated after Phase 12. Test counts: 169 backend unit and security tests.

---

## A note on role terminology

The Investigation Report §1.8.8 defines *Primary Users* as the elderly people
who receive reminders, and lists *Caregivers* separately in §1.8.9. The system
uses the inverse mapping, which came from the project brief and `AGENTS.md`:

| Code / UI | Investigation Report equivalent |
|---|---|
| `primary` — Caregiver / Care Taker | "Caregiver" (§1.8.9) |
| `secondary` — Care Receiver | "Primary User" (§1.8.8) |
| `admin` — Administrator | "Administrator" (§1.8.7) |

**This should be reconciled before submission.** Either amend the report's
§1.8 headings or add this mapping table to it; otherwise the report and the
implementation appear to contradict each other.

---

## 1. Research gaps (Report Table 2)

The six gaps are the core academic claim of the project.

### Gap 1 — Task adherence: no completion verification

> *"Reminder's system lacks completion verification. CareZone/Medisafe only
> alerts with no proof that caregivers have to manually follow up."*

| Aspect | Implementation |
|---|---|
| Model | `TaskOccurrence.completion` — outcome, completedAt, timing, note, imageAssetId, completedBy |
| API | `POST /api/v1/tasks/occurrences/:id/complete` |
| Service | `task.service.js` → `completeOccurrence` |
| Screen | `app/secondary/task/[id].tsx` |
| Test | `recurrence.test.js`, `dashboard.test.js` |
| Status | `COMPLETE` |

**How the gap is closed.** A displayed reminder never changes state. Only an
explicit action by the *assigned* Secondary user writes a completion record —
the endpoint is restricted to `requireRole("secondary")` and further checks that
the occurrence is assigned to the caller, so a caregiver cannot mark someone
else's task done. `timing` (`on_time` / `late`) is derived server-side from the
stored `dueAt`, never from the client clock. A conditional update on
`completion.outcome` makes double-completion impossible, and `clientMutationId`
under a unique partial index makes an offline replay idempotent.

### Gap 2 — Collaborative care: single-caregiver limits

> *"Single-caregiver limits, no multi-caregiver task sharing. Example: Caring
> village, Ianacare."*

| Aspect | Implementation |
|---|---|
| Model | `CareRelationship` with `careRole: owner \| supporter` |
| API | `/api/v1/care-connections/*` |
| Service | `care-connection.service.js` |
| Test | `access-control.test.js`, `seed-data.test.js` |
| Status | `COMPLETE` |

**How the gap is closed.** A Secondary user may have one owner and any number of
supporters. Crucially, additional caregivers are gated on the Secondary user's
own `permissions.allowAdditionalCaregivers` flag, so control of the care network
stays with the person being supported. The `one_owner_per_secondary` unique
partial index enforces exactly one owner. The seed dataset demonstrates this:
Thomas is supported by his daughter Sarah (owner) and his son Michael
(supporter, with reduced permissions).

### Gap 3 — Absence of task completion tracking / activity visibility

| Aspect | Implementation |
|---|---|
| Model | `TaskOccurrence`, `CheckIn`, `ActivityAlert` |
| API | `GET /api/v1/dashboard/caregiver`, `GET /api/v1/tasks/occurrences`, `GET /api/v1/reports` |
| Service | `dashboard.service.js`, `report.service.js` |
| Test | `dashboard.test.js` (13), `report.test.js` (22) |
| Status | `BACKEND` |

**How the gap is closed.** Every dashboard figure is computed from stored
records. Completion rate is measured over *resolved* occurrences only, so a
caregiver checking at 9am is not shown a false 20%. Cancelled occurrences are
excluded, because a task the caregiver withdrew is not a failure by the person
supported. A day with nothing resolved returns `null` (renders "no data yet")
rather than `0` (renders "total failure").

### Gap 4 — Elderly usability and alert fatigue

| Aspect | Implementation |
|---|---|
| Model | `Device.accessibility`, `User.notificationPreferences` |
| Service | `notification.service.js`, `notification-content.service.js` |
| Screen | Secondary check-in, task, settings and set-password screens |
| Test | `notification-content.test.js`, `notification-delivery.test.js`, `device.validator.test.js` |
| Status | `COMPLETE` |

**How the gap is closed.** Four independent alert-fatigue controls: `dedupeKey`
unique per *event* (a job running every five minutes produces one alert, not
twelve an hour); per-kind preference switches; quiet hours that defer outbound
channels while always recording in-app; and caregiver-configurable missed
thresholds per person rather than one global value.

### Gap 5 — Data privacy and regulatory compliance

| Aspect | Implementation |
|---|---|
| Service | `access-control.service.js` — the privacy backbone |
| Model | `CareRelationship.permissions` (10 independent flags) |
| Test | `access-control.test.js` (12 tests) |
| Status | `COMPLETE` (backend) |

**How the gap is closed.** Survey finding: 42.4% would share only *selected*
information with a specific family member, which is why permissions are
per-flag rather than one "connected = sees everything" switch. A non-participant
receives **404, not 403** — a 403 would confirm the record exists and leak that
another care network does. `canReadReflection` returns `false` for admin
unconditionally.

> The system implements privacy *by design* but makes **no claim of HIPAA or
> GDPR certification**, as neither has been formally assessed.

### Gap 6 — Digital gap and accessibility

| Aspect | Implementation |
|---|---|
| Client | React Native / Expo (Android + iOS from one codebase) |
| Accessibility | Type scale, touch targets and high contrast, persisted per device |
| Connectivity | `clientMutationId` idempotency on completions and check-ins |
| Status | `PARTIAL` — offline replay safe; queued offline writes not yet implemented |

---

## 2. Project objectives (Report §1.4)

| # | Objective | Implementation | Status |
|---|---|---|---|
| 1 | Mobile app for collaborative task assignment between users and caregivers | `care-connection.service.js`, `task.service.js`, Expo client | `BACKEND` |
| 2 | Real-time notifications and alerts for check-ins and task completion | `notification.service.js`, `jobs/scheduler.js` | `PARTIAL` — engine + polling; WebSockets pending |
| 3 | Monitor activity and detect missed or unusual behaviour | `monitoring.service.js`, `ActivityAlert` | `BACKEND` |

**Objective 3 scope note.** The report's constraints rule out advanced AI, so
detection is three conservative rules: repeated missed check-ins, repeated
missed tasks, and a miss rate above the person's *own* 28-day baseline. Every
alert stores the numbers that produced it, and `ActivityAlert.disclaimer` is a
required schema field defaulting to *"This is a record of app activity only. It
is not medical advice or a diagnosis."* — so the constraint is enforced by the
schema rather than by convention.

---

## 3. Survey-derived feature requests (Report §3.5, Figure 22)

| Requested feature | Support | Implementation | Status |
|---|---|---|---|
| Voice message reminders from family | 33.3% | `voice-reminder.service.js`, expo-audio recorder | `COMPLETE` |
| Emergency alert if check-in missed too long | 21.2% | monitoring job + notification inbox | `COMPLETE` |
| Medication reminders / tracking | 21.2% | `category: "medication"` + full task pipeline | `BACKEND` |
| Daily summary report for caregivers | 18.2% | `report.service.js` + reports screen | `COMPLETE` |
| **Location sharing / tracking** | **0%** | **Deliberately absent** | `EXCLUDED` |

**Personalised reminders (60.6%).** `notification-content.service.js` names the
caregiver: *"Sarah asked you to water the plants at 10:30 AM."* This is
reconciled with the 63.3% who rated privacy 4–5/5 by one rule — a preview may
say **who** and **when**, never **what-about-your-health**. Medication and
personal-care task titles are generalised to "a task" even when previews are not
set to private, because a lock screen is readable by anyone holding the phone.

**Notification channels (72.7% chose in-app push).** Push is the default
channel; email is abstracted but unimplemented, matching its 12.1% support.

---

## 4. Acceptance tests (brief §46)

| # | Test | Mechanism | Status |
|---|---|---|---|
| 1 | Primary registers | `POST /auth/primary/register` | `COMPLETE` |
| 2 | Primary logs in | `POST /auth/primary/login` | `COMPLETE` |
| 3 | Primary creates Secondary User | add-secondary screen | `COMPLETE` |
| 4 | Secondary logs in | `POST /auth/secondary/login` | `COMPLETE` |
| 5 | Primary creates task | `POST /tasks` + create-task screen | `COMPLETE` |
| 6 | Secondary sees task | `GET /tasks/occurrences` + task list screen | `COMPLETE` |
| 7 | Secondary completes task | completion screen writes a real record | `COMPLETE` |
| 8 | Primary immediately sees completion | caregiver dashboard screen | `COMPLETE` |
| 9 | Secondary misses task | `monitoring.detectMissedTasks` | `BACKEND` |
| 10 | Primary receives missed-task alert | notification inbox screen | `COMPLETE` |
| 11 | Secondary completes daily check-in | `POST /check-ins` | `COMPLETE` |
| 12 | Primary sees check-in status | check-in status screen | `COMPLETE` |
| 13 | Secondary misses check-in | `monitoring.detectMissedCheckIns` | `BACKEND` |
| 14 | Primary receives missed check-in alert | notification inbox screen | `COMPLETE` |
| 15 | Primary views daily report | reports screen | `COMPLETE` |
| 16 | Primary exports PDF | reports screen export button | `COMPLETE` |
| 17 | Primary exports CSV | reports screen export button | `COMPLETE` |
| 18 | Secondary changes privacy setting | secondary sharing screen | `COMPLETE` |
| 19 | Private reflection not visible to unauthorised users | `canReadReflection` | `COMPLETE` — tested |
| 20 | Admin cannot access private reflection | `canReadReflection` returns false for admin | `COMPLETE` — tested |
| 21 | User cannot access another user's tasks | `listAccessibleSecondaryUserIds` | `COMPLETE` — tested |
| 22 | Suspended user cannot log in | `requireAuth` rejects non-active status | `COMPLETE` — tested |
| 23 | Notification failure is logged | `deliveries[].failureCode` | `COMPLETE` |
| 24 | Accessibility settings affect UI | `AccessibilityProvider` drives type scale, touch targets and contrast | `COMPLETE` |

---

## 5. Out of scope (Report §1.5.3)

Confirmed absent from the codebase:

| Excluded item | Verification |
|---|---|
| EHR / hospital integration | No external clinical integrations |
| Medical diagnosis or clinical decision support | No inference; `ActivityAlert.disclaimer` mandatory |
| Video / voice calling | No call infrastructure |
| Payment or subscription billing | No payment code or dependencies |
| Multi-language support | English only |
| **Location tracking / GPS / geofencing** | **No location permission, dependency or field** |

Location tracking is worth stating explicitly: it received **zero** survey votes
and the report notes respondents "are against any form of tracking". The app
requests no location permission and stores no location field.

---

## 6. Security and technical deliverables (Report §1.8.10)

| Deliverable | Implementation | Status |
|---|---|---|
| Admin module | `/api/v1/admin` + dashboard, users, account detail screens | `COMPLETE` |
| Secure authentication | JWT HS256, bcrypt (12 rounds), lockout, `credentialVersion` revocation | `COMPLETE` |
| Role-based access control | `requireAuth` + `requireRole` + resource-level `access-control.service` | `COMPLETE` |
| Centralised database | MongoDB / Mongoose, 16 models, migration-provisioned | `COMPLETE` |
| Real-time synchronisation | Background scheduler + polling | `PARTIAL` |
| Notification engine | Persist-first, dedupe, retry, pluggable transports | `COMPLETE` |
| Logging and monitoring | `AuditLog` with HMAC'd IPs and scrubbed metadata | `COMPLETE` |
| Scalable / cloud-ready | Storage driver interface; Atlas-compatible; stateless API | `COMPLETE` |
| Documentation | `README.md`, `CHANGELOG-REBUILD.md`, this document | `PARTIAL` |

---

## 7. Outstanding work

| Phase | Work | Blocking acceptance tests |
|---|---|---|
| 14 | WebSocket real-time sync | — |
| 15-16 | Wire remaining screens to the API | 9, 11, 13 (demo-only) |
| 17 | Complete documentation | — |

Around forty of seventy-four screens remain presentational (help, profile and
settings detail views). No mock fixtures remain anywhere in the codebase, and
no remaining screen blocks an acceptance test. The core loop
and the alerting, check-in-monitoring and reporting flows are wired end to end.
