# Collaborative Daily Check-in and Reminder Platform

## 1. Project Name

**Collaborative Daily Check-in and Reminder Platform for Monitoring and Enhancing User Well-being**

---

## 2. Project Purpose

This is a mobile application for caregivers and people who need regular reminders.

The system allows a Primary User to manage and support a Secondary User by assigning tasks, setting reminders, checking task completion, viewing daily check-ins, and reviewing reports.

The application is mainly designed for:

- Elderly people
- People who often forget daily tasks
- People recovering from illness or surgery
- People who need help following a routine
- Family members and caregivers

The system does not provide medical diagnosis or medical advice.

---

## 3. User Roles

### Admin

The Admin manages the overall system.

### Primary User

The Primary User is the caregiver, family member, or person who creates an account and supports another person.

Main role:

- Create and manage Secondary Users
- Assign tasks
- Set reminders
- View task completion
- View daily check-ins
- View reports
- Receive missed-task and missed-check-in alerts

### Secondary User

The Secondary User is the person receiving reminders and support.

Main role:

- Log in using the Primary User connection
- View assigned tasks
- Receive reminders
- Mark tasks as completed
- Upload an optional completion image
- Complete daily check-ins
- View task and check-in history

Recommended role names in code:

```txt
admin
primary
secondary
```

---

## 4. Technology Stack

### Frontend

- React Native
- Expo SDK 57
- NativeWind
- TypeScript
- Android support
- IOs Support
### Backend

- Node.js
- Express.js
- REST API
- JWT authentication
- Mongoose

### Database

- MongoDB

### Notifications

- Expo Push Notifications
- Local notifications
- Email notifications where required
- OTP service for phone verification

### Local Development Storage

During local development, files are stored in a local upload folder.

Local files include:

- Profile images
- Task completion images
- Voice reminder files
- Exported reports

Recommended local folder:

```txt
backend/uploads/
```

### Development Environment

The first version and MVP are developed and tested locally.

Local services:

- React Native app through Expo
- Node.js and Express backend on localhost
- MongoDB running locally or through Docker
- Local upload folder for files
- Console and local log files for debugging

### Future Cloud Deployment

AWS deployment will be done after the local MVP is complete and stable.

Planned future services:

- AWS EC2 for the backend
- AWS S3 for uploaded files
- AWS CloudWatch for logs
- MongoDB Atlas for the production database

AWS is not required during the first development stage.

---

## 5. Main App Flow

### Primary User Account Creation

The Primary User creates an account using:

- Full name
- Email
- Phone number
- Password
- Timezone
- Notification preference

The Primary User can also log in using Google OAuth.

### Adding a Secondary User

The Primary User adds a Secondary User by entering:

- Full name
- Relationship
- Phone number if available
- Date of birth if needed
- Profile image if needed
- Daily check-in time
- Reminder preference
- Accessibility preference
- Username
- Temporary password

The Primary User creates a globally unique username and a temporary password
for the Secondary User. The temporary password must be changed or reset through
the Primary User when required.

Example:

```txt
Secondary Username: ram.shrestha
Temporary Password: generated securely by the backend
```

### Secondary User First Login

1. Open the application.
2. Select Secondary User.
3. Enter the username created by the Primary User.
4. Enter the password created by the Primary User.
5. The backend verifies the account and role.
6. The Secondary User logs in.

The Primary User can reset the Secondary User's password, pause login access,
or remove a connected device. Do not implement a second OTP/PIN login flow for
Secondary Users.

### Admin Login

Admin accounts are created by the system owner.

Admin login uses:

- Email
- Password
- Optional two-factor authentication

---

## 6. Primary User Features

### Account

- Register
- Login
- Logout
- Google login
- Reset password
- Update profile
- Change password
- Change timezone
- Change notification settings
- Delete account

### Secondary User Management

- Add Secondary User
- Edit Secondary User
- View Secondary User
- Activate or deactivate Secondary User
- Reset Secondary User password
- Remove trusted device
- Manage data-sharing permission
- Add another caregiver later if allowed

### Task Management

The Primary User can create a task with:

- Task title
- Description
- Category
- Date
- Start time
- Due time
- Reminder time
- Priority
- Repeat option
- Optional image
- Optional voice reminder
- Completion proof requirement
- Snooze option
- Missed-task alert time

Task categories:

- Medication
- Meal
- Exercise
- Appointment
- Household
- Personal care
- General

Repeat options:

- One time
- Daily
- Selected weekdays
- Weekly
- Monthly
- Custom

### Reminder Management

- Create reminder
- Edit reminder
- Delete reminder
- Pause reminder
- Set recurring reminder
- Set more than one reminder
- Record voice reminder
- Select alarm sound
- Enable or disable snooze
- Set missed-task alert

### Monitoring

The Primary User can view:

- Pending tasks
- Completed tasks
- Missed tasks
- Overdue tasks
- On-time tasks
- Late tasks
- Completion images
- Completion notes
- Completion time
- Daily check-in status
- Check-in history

### Alerts

The Primary User receives alerts when:

- Important task is missed
- Task remains incomplete
- Daily check-in is missed
- Several tasks are repeatedly missed
- Several check-ins are repeatedly missed

### Dashboard

The Primary User dashboard shows:

- Total tasks today
- Completed tasks
- Pending tasks
- Missed tasks
- Completion rate
- Latest check-in
- Missed check-in warning
- Recent activity
- Current streak

### Reports

- Daily task report
- Weekly task report
- Monthly task report
- Task completion rate
- Missed-task history
- Check-in history
- Mood trend
- Sleep trend
- Stress trend
- Activity summary
- PDF export
- CSV export

---

## 7. Secondary User Features

### Login

- Username and password login
- Credentials created by the Primary User
- Password reset by the Primary User
- Connected-device management
- Logout

### Home Screen

The home screen shows:

- Greeting
- Current date
- Next task
- Today's tasks
- Completed tasks
- Pending tasks
- Check-in status
- Large check-in button

### Task List

Task groups:

- Now
- Upcoming
- Completed
- Missed

### Task Details

- Task title
- Description
- Time
- Category
- Person who assigned the task
- Voice reminder
- Current status

Task actions:

- Mark as completed
- Unable to complete
- Snooze
- Add optional image
- Add optional note

### Reminder Notification

Reminder types:

- Push notification
- Alarm sound
- Voice reminder
- Vibration
- In-app reminder

Reminder actions:

- Mark as done
- Open task
- Snooze
- Remind later

### Daily Check-in

The daily check-in should take less than 30 seconds.

Check-in fields:

#### Mood

- Very good
- Good
- Okay
- Low
- Very low

#### Energy

- High
- Normal
- Low

#### Sleep

- Good
- Average
- Poor

#### Stress

- Not stressed
- Slightly stressed
- Very stressed

#### Daily Activities

- Completed
- Partially completed
- Not completed

#### Optional Reflection

The user can write a short note.

Reflection visibility:

- Private
- Shared with Primary User

Emoji input can be used.

### History

- Task history
- Check-in history
- Calendar view
- Current streak
- Weekly progress
- Mood history

### Accessibility

- Large text
- Large buttons
- High contrast
- Reminder volume
- Vibration
- Voice reminder preference
- Simple navigation

---

## 8. Admin Features

### Dashboard

- Total Primary Users
- Total Secondary Users
- Active users
- Inactive users
- New registrations
- Total tasks
- Completed tasks
- Missed tasks
- Total check-ins
- Failed notifications
- User reports

### User Management

- View users
- Search users
- Filter users by role
- View basic account details
- Activate account
- Suspend account
- Restore account
- Delete account
- Reset access
- View registration date
- View last login

### System Activity

- Login activity
- Failed login attempts
- OTP requests
- Notification status
- File upload errors
- System errors
- Suspicious activity

### Settings

- Default missed-task alert time
- Default check-in time
- Maximum image size
- Maximum voice-note length
- OTP expiry time
- Notification templates
- Account suspension rules
- Data retention period
- Maintenance mode

### Reports and Issues

The Admin can review:

- Login problems
- Notification problems
- Privacy complaints
- Unknown caregiver connection
- Misuse reports
- Task-related reports

The Admin should not normally view private reflections or private personal content.

---

## 9. Screens

### Common Screens

- Splash
- Introduction
- Role selection
- Login
- Forgot password
- OTP verification
- Notification permission
- Terms and privacy
- Help and support
- No internet

### Primary User Screens

- Registration
- Login
- Home dashboard
- Secondary User list
- Add Secondary User
- Edit Secondary User
- Secondary User details
- Task list
- Create task
- Edit task
- Task details
- Reminder settings
- Voice reminder recording
- Check-in status
- Check-in history
- Reports
- Daily report
- Weekly report
- Monthly report
- Alerts
- Notification history
- Profile
- Privacy settings
- Notification settings
- Connected devices
- Help and support

Primary bottom navigation:

```txt
Home
Tasks
People
Reports
Profile
```

### Secondary User Screens

- Secondary login
- Home
- Today's tasks
- Task details
- Complete task
- Upload image
- Daily check-in
- Check-in success
- Task history
- Check-in history
- Progress
- Notifications
- Profile
- Accessibility settings
- Help

Secondary bottom navigation:

```txt
Home
Tasks
Check-in
History
Profile
```

### Admin Screens

- Admin login
- Admin dashboard
- Primary User management
- Secondary User management
- User details
- Suspended accounts
- Activity logs
- User reports
- Notification status
- System settings
- Admin profile

Admin bottom navigation:

```txt
Dashboard
Users
Activity
Reports
Settings
```

---

## 10. UI Design

### Colours

```txt
Primary Dark: #293681
Primary Blue: #4274D9
Light Blue: #95CCDD
Background: #D0E7E6
White: #FFFFFF
Text: #1E2433
Success: #2E9D61
Warning: #E7A23B
Error: #D9534F
Disabled: #A7ACB8
```

### Font

```txt
Poppins
```

### UI Rules

- Large buttons
- Large icons
- Simple words
- Clear task status
- Minimum touch size around 48px
- Simple navigation
- Avoid too much text
- Avoid too many actions on one screen
- Confirm important actions
- Use text with colours and icons
- Make check-in and complete buttons easy to reach

Task status examples:

```txt
Completed
Pending
Missed
Overdue
```

---

## 11. Notification Rules

### Task Reminder

Sent before the task time.

### Due Reminder

Sent when the task is due.

### Snooze Reminder

Options:

- 5 minutes
- 10 minutes
- 15 minutes
- 30 minutes
- 1 hour

### Missed Task Alert

Sent to the Primary User when a task is not completed within the selected time.

### Missed Check-in Alert

Sent to the Primary User when the Secondary User has not checked in by the selected time.

### Smart Reminder

Simple rule-based alerts:

- Task frequently missed
- Notification not opened
- More than one task missed
- More than one check-in missed

Avoid too many notifications.

---

## 12. Check-in and Pattern Reports

The first version uses simple rules.

Examples:

- Two missed check-ins
- Three missed tasks in seven days
- Falling completion rate
- Repeated low mood
- Repeated poor sleep
- Repeated high stress

The system only shows patterns.

The system does not give:

- Medical diagnosis
- Medical advice
- Emergency confirmation

---

## 13. Support Features

The Primary User can send simple messages:

- Proud of you
- Great job
- Take care
- Keep going
- Thank you for checking in

Custom short messages can also be used.

Public posts, public profiles, and public check-ins are not included.

---

## 14. Streaks and Achievements

- Daily check-in streak
- Task completion streak
- Seven-day completion badge
- Thirty-day check-in badge
- Weekly goal badge

No public leaderboard.

---

## 15. Privacy and Security

### Authentication

- Password hashing
- JWT access token
- Refresh token
- OTP expiry
- Login attempt limit
- Optional two-factor authentication
- Trusted device management
- Secure logout

### Access Control

- Admin only accesses admin functions
- Primary User only accesses connected Secondary Users
- Secondary User only accesses own data
- API checks role and ownership

### Privacy Controls

The Secondary User can control:

- Reflection visibility
- Completion image sharing
- Check-in information sharing
- Additional caregiver access
- Missed check-in alerts

### Data Protection

- Use HTTPS
- Encrypt sensitive data
- Do not show private information in notification previews
- Do not log passwords or OTP values
- Allow account deletion
- Keep security logs
- Use data retention rules
- Store minimum required personal information

---

## 16. Offline Support

Basic offline support:

- Cache today's tasks
- Show downloaded tasks
- Mark task completed offline
- Complete check-in offline
- Save update locally
- Sync when internet returns
- Show pending sync status

---

## 17. MongoDB Collections

The canonical database design is documented in
`backend/database/docs/DATABASE_SCHEMA.txt`. It contains these 15 collections:

1. `users` - accounts, roles, login identifiers, profiles, and preferences
2. `careRelationships` - Primary/Secondary authorization and sharing boundary
3. `tasks` - reusable task definitions and reminder policies
4. `taskOccurrences` - scheduled task instances with embedded completion data
5. `checkInSchedules` - repeating check-in schedules and revisions
6. `checkIns` - expected/submitted daily check-ins and private reflections
7. `devices` - installations, push tokens, trust state, and accessibility
8. `authSessions` - hashed refresh-token sessions and revocation state
9. `notifications` - inbox entries, reminders, alerts, and delivery outcomes
10. `mediaAssets` - protected metadata for locally stored or S3 files
11. `otpRecords` - short-lived Primary verification, reset, and Admin 2FA codes
12. `reportExports` - PDF/CSV export jobs and generated asset references
13. `supportTickets` - help requests and Admin issue workflow
14. `auditLogs` - append-only security and administrative history
15. `systemSettings` - the single global non-secret configuration document

Task completion is embedded in `taskOccurrences`; there is no separate
`taskCompletions` collection. Device tokens belong to `devices`. Derived report
metrics are calculated from source data; only export jobs belong in
`reportExports`.

---

## 18. Backend Modules

```txt
auth
users
care-relationships
tasks
task-occurrences
check-in-schedules
check-ins
devices
auth-sessions
notifications
uploads
report-exports
support-tickets
admin
audit-logs
system-settings
```

---

## 19. Suggested Project Structure

```txt
project-root/
|
|-- mobile/
|   |-- app/
|   |-- components/
|   |-- screens/
|   |-- services/
|   |-- hooks/
|   |-- store/
|   |-- utils/
|   |-- assets/
|   |-- types/
|
|-- backend/
|   |-- src/
|   |   |-- config/
|   |   |-- controllers/
|   |   |-- middleware/
|   |   |-- models/
|   |   |-- routes/
|   |   |-- services/
|   |   |-- validators/
|   |   |-- jobs/
|   |   |-- utils/
|   |
|   |-- tests/
|
|-- README.md
```

---

## 20. Environment Variables

```env
PORT=5000
NODE_ENV=development

MONGODB_URI=

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=

OTP_EXPIRY_MINUTES=5
OTP_PROVIDER_API_KEY=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

UPLOAD_DIR=uploads
PUBLIC_FILE_URL=http://localhost:5000/uploads

# Future AWS values
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=

EXPO_ACCESS_TOKEN=

EMAIL_HOST=
EMAIL_PORT=
EMAIL_USER=
EMAIL_PASSWORD=
```

Do not upload secret values to GitHub.

---

## 21. Minimum Working Version

The first version must include:

1. Primary User registration
2. Primary User login
3. Google login
4. Secondary User creation
5. Secondary username/password login
6. Primary-managed Secondary credential reset
7. Role-based access
8. Task creation
9. Recurring tasks
10. Push notifications
11. Task completion
12. Optional completion image
13. Daily check-in
14. Primary User dashboard
15. Task reports
16. Missed-task alerts
17. Missed check-in alerts
18. Profile management
19. Admin user management
20. Basic history
21. Privacy settings
22. AWS deployment

---

## 22. Development Phases

### Phase 1 - Local Setup

- Create React Native Expo project
- Create Node.js and Express backend
- Connect local MongoDB
- Create local upload folder
- Add authentication and role-based access
- Test the application on local devices

### Phase 2 - Local MVP

- Complete Primary User features
- Complete Secondary User features
- Complete Admin user management
- Add tasks and recurring reminders
- Add daily check-ins
- Add reports and alerts
- Test full user flows locally
- Fix major bugs

### Phase 3 - Cloud Preparation

Before moving to AWS:

- Move all settings to environment variables
- Keep file upload logic inside one storage service
- Keep database connection inside one configuration file
- Remove hardcoded localhost URLs
- Add production error handling
- Add production logging
- Prepare MongoDB data migration
- Prepare S3 upload support

### Phase 4 - AWS Deployment

- Deploy backend to AWS EC2
- Move uploaded files to AWS S3
- Connect MongoDB Atlas
- Use CloudWatch for logs
- Update mobile app API URL
- Test production notifications
- Test production file uploads
- Test all roles in the deployed system

## 23. Later Features

- Multiple caregivers
- Care Circle
- PDF export
- CSV export
- Voice reminder recording
- Advanced charts
- Better offline sync
- Streak badges
- Supportive reactions
- Email notifications
- Two-factor authentication
- Advanced pattern detection

---

## 24. Out of Scope

- Medical diagnosis
- Medical advice
- Hospital system integration
- Electronic Health Record integration
- Video calls
- Voice calls
- Payment system
- Subscription system
- Public profiles
- Public check-ins
- Public leaderboard
- Continuous location tracking
- Automatic emergency-service contact
- Advanced AI diagnosis
- Full multilingual support

---

## 24.1 Local-to-AWS Migration Notes

Moving from local development to AWS should not require rebuilding the application.

The migration will mainly involve:

- Changing environment variables
- Changing the backend API URL
- Moving files from the local upload folder to S3
- Connecting the backend to MongoDB Atlas
- Deploying the Express server to EC2
- Testing notifications and uploads in production

To keep migration simple:

- Do not hardcode localhost URLs
- Use environment variables
- Keep file upload code in a separate storage service
- Keep MongoDB connection settings in one configuration file
- Use the same MongoDB models locally and in production
- Store file URLs in the database instead of raw file data

## 25. Testing

### Unit Testing

- Login
- Validation
- Task creation
- Task completion
- Check-in
- Reminder scheduling

### Integration Testing

- Create task
- Save task
- Send reminder
- Complete task
- Update dashboard
- Save check-in
- Send missed alerts

### Notification Testing

- Scheduled reminder
- Recurring reminder
- Snooze
- Missed-task alert
- Missed check-in alert
- Timezone change

### Usability Testing

Test with:

- Elderly users
- Non-technical users
- Caregivers
- Users with larger text settings

### Security Testing

- Wrong role access
- Accessing another user's data
- Expired OTP
- Repeated login attempts
- Invalid file upload
- Invalid API request
- Missing authentication

---

## 26. Development Method

Use Agile with Kanban.

Kanban columns:

```txt
Backlog
To Do
In Progress
Testing
Done
```

A task is Done only after:

- Development is complete
- Validation is complete
- Testing is complete
- Major issues are fixed
- Documentation is updated

---

## 27. Rules for Agents Working on This Project

- Use the technology stack in this file.
- Keep the user roles as Admin, Primary User, and Secondary User.
- Primary User means caregiver.
- Secondary User means care recipient.
- Use React Native with Expo SDK 57 and NativeWind.
- Use Node.js with Express for the backend.
- Use MongoDB with Mongoose.
- Use local MongoDB during the MVP stage.
- Use local file storage during the MVP stage.
- Keep database and file storage code ready for later cloud replacement.
- Do not add AWS services before the local MVP is stable unless specifically requested.
- Use TypeScript where possible.
- Keep the Secondary User interface simple.
- Use large buttons and clear text.
- Do not add medical diagnosis features.
- Do not add public social features.
- Do not change the account connection flow without asking.
- Do not replace MongoDB with SQL.
- Do not replace Expo with another mobile framework.
- Do not add unnecessary features before the minimum version is complete.
- Check role and ownership in every protected API.
- Keep private reflections hidden unless the Secondary User shares them.
- Avoid too many notifications.
- Keep the app useful for elderly and non-technical users.
- Follow the colours and font listed in this file.
- Update this file when the main project scope changes.

---

## 28. Current Project Status

```txt
Local MongoDB schema and the first Express User CRUD slice are implemented.
JWT authentication and Primary-to-Secondary creation orchestration are next.
```
