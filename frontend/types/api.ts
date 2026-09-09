export type UserRole = "admin" | "primary" | "secondary";

export type UserStatus =
  | "active"
  | "login_disabled"
  | "suspended"
  | "deletion_requested"
  | "deleted";

export type SafeUser = {
  id: string;
  role: UserRole;
  status: UserStatus;
  profile: {
    fullName: string;
    phoneE164?: string;
    emailNormalized?: string;
    usernameNormalized?: string;
    dateOfBirth?: string;
    timezone: string;
    avatarAssetId?: string;
  };
  access: {
    mustChangePassword: boolean;
    passwordChangedAt?: string;
    lastLoginAt?: string;
  };
  notificationPreferences?: NotificationPreferences;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type NotificationPreferences = {
  missedImportantTasks?: boolean;
  incompleteTasks?: boolean;
  missedCheckIns?: boolean;
  patternAlerts?: boolean;
  channel?: "push" | "email" | "both";
  newLoginAlerts?: boolean;
  hidePrivateNotificationPreviews?: boolean;
};

export type ApiErrorEnvelope = {
  error: {
    code: string;
    message: string;
    requestId?: string;
    fieldErrors?: Record<string, string>;
  };
};

export type RegisterPrimaryInput = {
  fullName: string;
  phone?: string;
  email: string;
  password: string;
};

export type RegisterPrimaryResponse = {
  data: { user: SafeUser; verificationRequired: true };
};

export type LoginPrimaryInput = {
  phone: string;
  password: string;
};

export type LoginInput = {
  identifier: string;
  password: string;
  rememberMe?: boolean;
};

export type LoginPrimaryResponse = {
  data: {
    user: SafeUser;
    tokens: {
      accessToken: string;
      tokenType: "Bearer";
      expiresInSeconds: number;
    };
  };
};

export type LoginSecondaryInput = {
  username: string;
  password: string;
};

export type LoginSecondaryResponse = LoginPrimaryResponse;

export type LoginAdminInput = {
  email: string;
  password: string;
};

export type LoginAdminResponse = LoginPrimaryResponse;

export type LoginResponse = LoginPrimaryResponse;

export type CurrentUserResponse = {
  data: { user: SafeUser };
};

export type UpdateCurrentUserInput = {
  fullName?: string;
  phone?: string;
  email?: string;
  timezone?: string;
  notificationPreferences?: NotificationPreferences;
};

export type UpdateCurrentUserResponse = {
  data: { user: SafeUser };
};

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

export type ChangePasswordResponse = {
  data: {
    passwordChanged: true;
    tokens: {
      accessToken: string;
      tokenType: "Bearer";
      expiresInSeconds: number;
    };
  };
};

export type Device = {
  id: string;
  installationId: string;
  platform: "android" | "ios";
  deviceName?: string;
  manufacturer?: string;
  modelName?: string;
  osName?: string;
  osVersion?: string;
  timezone?: string;
  appVersion?: string;
  status: "active" | "revoked";
  trustedAt?: string;
  lastSeenAt?: string;
  hasPushToken: boolean;
  security?: { appLockEnabled?: boolean };
};

/* --------------------------------- care --------------------------------- */

export type CarePermissions = {
  manageCredentials: boolean;
  manageTasks: boolean;
  viewTaskStatus: boolean;
  viewCompletionNotes: boolean;
  viewCompletionImages: boolean;
  viewCheckInSummary: boolean;
  receiveMissedTaskAlerts: boolean;
  receiveMissedCheckInAlerts: boolean;
  sendSupportMessages: boolean;
  allowAdditionalCaregivers: boolean;
};

export type CareParticipant = {
  id: string;
  fullName: string;
  username?: string;
  timezone: string;
  status: UserStatus;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  phone?: string;
  dateOfBirth?: string;
};

export type CareConnection = {
  id: string;
  status: "pending_consent" | "active" | "paused" | "revoked";
  careRole: "owner" | "supporter";
  relationshipLabel: string;
  permissions: CarePermissions;
  connectedAt?: string;
  createdAt: string;
  /** The other party, from the caller's point of view. */
  counterpart?: CareParticipant;
  /** Present only when the caller is the caregiver. */
  secondaryUser?: {
    id: string;
    fullName: string;
    username?: string;
    timezone: string;
    status: UserStatus;
    mustChangePassword: boolean;
    lastLoginAt?: string;
    phone?: string;
    dateOfBirth?: string;
  };
  checkInSchedule?: {
    id: string;
    enabled: boolean;
    timeMinute: number;
    timezone: string;
    reminderLeadMinutes: number;
    missedAfterMinutes: number;
    missedAlertEnabled: boolean;
  };
};

export type ListConnectionsResponse = {
  data: { connections: CareConnection[]; total: number };
};

export type CreateSecondaryUserInput = {
  fullName: string;
  relationshipLabel: string;
  username: string;
  temporaryPassword: string;
  /** Whether the person must choose their own password at first login. */
  mustChangePassword?: boolean;
  phone?: string;
  dateOfBirth?: string;
  timezone?: string;
  checkIn?: {
    timeMinute?: number;
    reminderLeadMinutes?: number;
    missedAfterMinutes?: number;
    missedAlertEnabled?: boolean;
  };
  permissions?: Partial<CarePermissions>;
};

export type CreateSecondaryUserResponse = {
  data: { connection: CareConnection; temporaryPassword: string };
};

/* --------------------------------- tasks -------------------------------- */

export type TaskCategory =
  | "medication"
  | "meal"
  | "exercise"
  | "appointment"
  | "household"
  | "personal_care"
  | "general";

export type OccurrenceState =
  | "scheduled"
  | "completed"
  | "unable"
  | "missed"
  | "cancelled";

export type TaskOccurrence = {
  id: string;
  taskId: string;
  localDate: string;
  scheduledStartAt: string;
  dueAt: string;
  state: OccurrenceState;
  title?: string;
  category?: TaskCategory;
  priority?: "normal" | "high";
  snoozedUntil?: string;
  snoozeCount: number;
  missedAt?: string;
  completion?: {
    outcome: "completed" | "unable";
    completedAt: string;
    timing: "on_time" | "late";
    completedByUserId: string;
    note?: string;
    imageAssetId?: string;
    noteWithheld: boolean;
    imageWithheld: boolean;
  };
};

export type ListOccurrencesResponse = {
  data: { occurrences: TaskOccurrence[]; total: number };
};

export type CompleteOccurrenceInput = {
  outcome: "completed" | "unable";
  note?: string;
  imageAssetId?: string;
  clientMutationId?: string;
  clientRecordedAt?: string;
};

export type CompleteOccurrenceResponse = {
  data: { occurrence: TaskOccurrence; replayed: boolean };
};

export type CreateTaskInput = {
  assignedToUserId: string;
  title: string;
  description?: string;
  category?: TaskCategory;
  priority?: "normal" | "high";
  requireCompletionImage?: boolean;
  voiceAssetId?: string | null;
  schedule: {
    timezone?: string;
    startLocalDate: string;
    startMinute: number;
    dueOffsetMinutes?: number;
    recurrence?: {
      frequency: "none" | "daily" | "weekly" | "monthly";
      interval?: number;
      weekdays?: number[];
      monthDays?: number[];
      untilLocalDate?: string;
      occurrenceCount?: number;
      monthOverflowPolicy?: "skip" | "last_day";
    };
  };
};

export type Task = {
  id: string;
  assignedToUserId: string;
  title: string;
  description?: string;
  category?: TaskCategory;
  priority?: "normal" | "high";
  schedule: CreateTaskInput["schedule"];
  requireCompletionImage?: boolean;
  reminderPolicy?: { presentation?: { voiceAssetId?: string | null } };
  state: "active" | "paused" | "archived";
};

export type CreateTaskResponse = {
  data: { task: { id: string; title: string }; occurrencesCreated: number };
};

/* ------------------------------- check-ins ------------------------------- */

export type CheckInMood = "very_good" | "good" | "okay" | "low" | "very_low";
export type CheckInEnergy = "high" | "normal" | "low";
export type CheckInSleep = "good" | "average" | "poor";
export type CheckInStress = "not_stressed" | "slightly_stressed" | "very_stressed";
export type CheckInActivities = "completed" | "partially_completed" | "not_completed";

export type CheckInAnswers = {
  mood: CheckInMood;
  energy: CheckInEnergy;
  sleep: CheckInSleep;
  stress: CheckInStress;
  activities: CheckInActivities;
};

export type CheckIn = {
  id: string;
  localDate: string;
  timezone: string;
  scheduledFor: string;
  dueAt: string;
  state: "scheduled" | "submitted" | "missed" | "cancelled";
  answers?: Partial<CheckInAnswers>;
  submittedAt?: string;
  reflection?: {
    visibility: "private" | "shared";
    text?: string;
    withheld: boolean;
  };
};

export type SubmitCheckInInput = {
  answers: Partial<CheckInAnswers>;
  reflection?: { text?: string; visibility: "private" | "shared" };
  localDate?: string;
  clientMutationId?: string;
  clientRecordedAt?: string;
};

export type SubmitCheckInResponse = {
  data: { checkIn: CheckIn; edited?: boolean; replayed: boolean };
};

export type TodayCheckInResponse = {
  data: {
    checkIn: CheckIn;
    schedule: { timeMinute: number; timezone: string; missedAfterMinutes: number };
  };
};

export type ListCheckInsResponse = {
  data: { checkIns: CheckIn[]; total: number };
};

export type CheckInStatusResponse = {
  data: {
    secondaryUserId: string;
    timezone: string;
    today: {
      localDate: string;
      state: "scheduled" | "submitted" | "missed" | "cancelled" | "not_scheduled";
      submittedAt?: string;
      dueAt?: string;
    };
    lastCheckInAt?: string;
    lastCheckInLocalDate?: string;
    currentStreakDays: number;
    missedInLast30Days: number;
    scheduledTimeMinute?: number;
  };
};

/* ----------------------------- notifications ----------------------------- */

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  preview: string;
  relatedEntity?: { type: string; id: string };
  readAt?: string;
  createdAt: string;
  deliveryStatus: {
    channel: string;
    status: string;
    attemptCount: number;
    failureCode?: string;
  }[];
};

export type ListNotificationsResponse = {
  data: { notifications: AppNotification[]; total: number; unreadCount: number };
};

/* --------------------------------- files --------------------------------- */

export type UploadPurpose =
  | "profile_image"
  | "task_attachment"
  | "completion_proof"
  | "voice_reminder"
  | "report_export";

export type MediaAsset = {
  id: string;
  purpose: UploadPurpose;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  createdAt: string;
};

/* ------------------------------- dashboard ------------------------------- */

export type TaskSummary = {
  withheld?: boolean;
  total: number;
  completed: number;
  unableToComplete: number;
  missed: number;
  pending: number;
  cancelled: number;
  completionRate: number | null;
  resolvedCount: number;
  overdueNow: number;
  dueWithinHour: number;
  nextDueAt?: string;
};

export type CheckInSummary = {
  withheld?: boolean;
  todayState: "scheduled" | "submitted" | "missed" | "cancelled" | "not_scheduled";
  submittedAt?: string;
  dueAt?: string;
  lastCheckInAt?: string;
  lastCheckInLocalDate?: string;
  currentStreakDays: number;
  missedInLast30Days: number;
  scheduledTimeMinute?: number;
};

export type ActivityAlertView = {
  id: string;
  rule: string;
  summary: string;
  disclaimer: string;
  evidence: {
    windowDays: number;
    observed: number;
    threshold: number;
    baselineRate?: number;
    observedRate?: number;
  };
  createdAt: string;
};

export type PersonSummary = {
  relationshipId: string;
  secondaryUser: { id: string; fullName?: string; timezone: string; status?: UserStatus };
  relationshipLabel: string;
  connectionStatus: string;
  localDate: string;
  tasks?: Partial<TaskSummary> & { withheld?: boolean };
  checkIn?: Partial<CheckInSummary> & { withheld?: boolean };
  activityAlerts: ActivityAlertView[];
  needsAttention: boolean;
};

export type CaregiverDashboardResponse = {
  data: {
    people: PersonSummary[];
    hasConnections: boolean;
    totals: {
      peopleSupported: number;
      tasksToday: number;
      completedToday: number;
      pendingToday: number;
      missedToday: number;
      overdueNow: number;
      completionRate: number | null;
      checkedInToday: number;
      awaitingCheckIn: number;
      missedCheckInToday: number;
      openActivityAlerts: number;
      peopleNeedingAttention: number;
    };
  };
};

export type SecondaryHomeResponse = {
  data: {
    fullName?: string;
    localDate: string;
    timezone: string;
    tasks: {
      total: number;
      completed: number;
      remaining: number;
      missed: number;
      nextUp: { id: string; title?: string; category?: string; dueAt: string } | null;
      topTasks: {
        id: string;
        title?: string;
        category?: string;
        scheduledStartAt: string;
        dueAt: string;
        snoozedUntil?: string;
      }[];
    };
    checkIn: {
      done: boolean;
      state: string;
      dueAt?: string;
      currentStreakDays: number;
    };
  };
};

/* -------------------------------- reports -------------------------------- */

export type ReportPeriod = "daily" | "weekly" | "monthly" | "custom";

export type TrendDirection = {
  direction: "up" | "down" | "steady" | "not_enough_data";
  change: number | null;
};

export type Report = {
  generatedAt: string;
  disclaimer: string;
  period: {
    type: ReportPeriod;
    fromLocalDate: string;
    toLocalDate: string;
    days: number;
    timezone: string;
  };
  subject: { id: string; fullName?: string };
  tasks: {
    total: number;
    completed: number;
    unableToComplete: number;
    missed: number;
    pending: number;
    cancelled: number;
    resolved: number;
    completionRate: number | null;
    onTime: number;
    late: number;
    punctualityRate: number | null;
    byCategory: Record<string, { total: number; completed: number; missed: number }>;
  };
  checkIns: {
    expected: number;
    submitted: number;
    missed: number;
    submissionRate: number | null;
    averages: {
      mood: number | null;
      energy: number | null;
      sleep: number | null;
      stressLevel: number | null;
      activities: number | null;
    };
    scaleMax: Record<string, number>;
    trend: { localDate: string; mood?: number; sleep?: number; stressLevel?: number }[];
    currentStreakDays: number;
    trends: {
      mood: TrendDirection;
      sleep: TrendDirection;
      stressLevel: TrendDirection;
      energy: TrendDirection;
    } | null;
  };
  activityAlerts: {
    rule: string;
    summary: string;
    disclaimer: string;
    status: string;
    createdAt: string;
  }[];
  dailyBreakdown: {
    localDate: string;
    tasks: {
      total: number;
      completed: number;
      missed: number;
      unableToComplete: number;
      pending: number;
      completionRate: number | null;
    };
    checkIn: {
      state: string;
      mood?: string;
      sleep?: string;
      stress?: string;
    };
  }[];
};

export type ReportResponse = { data: { report: Report } };

/* ----------------------------- accessibility ----------------------------- */

export type ReminderVolume = "muted" | "low" | "medium" | "loud";

export type AccessibilitySettings = {
  reminderVibration: boolean;
  voiceReminders: boolean;
  reminderVolume: ReminderVolume;
};

export type RegisterDeviceInput = {
  installationId: string;
  platform: "android" | "ios";
  deviceName?: string;
  manufacturer?: string;
  modelName?: string;
  osName?: string;
  osVersion?: string;
  timezone?: string;
  appVersion?: string;
  expoPushToken?: string;
};

/* ---------------------------------- admin --------------------------------- */

export type AdminDashboardResponse = {
  data: {
    generatedAt: string;
    users: {
      admins: number;
      primaryUsers: number;
      secondaryUsers: number;
      total: number;
      active: number;
      suspended: number;
      loginDisabled: number;
      pendingDeletion: number;
      deleted: number;
      newInLast7Days: number;
      signedInLast7Days: number;
    };
    care: { activeConnections: number; totalTasks: number };
    activity: {
      occurrencesCompleted: number;
      occurrencesMissed: number;
      occurrencesPending: number;
      occurrencesUnable: number;
      checkInsSubmitted: number;
      checkInsMissed: number;
    };
    notifications: { total: number; withFailedDelivery: number };
    security: { deniedAuthAttemptsLast24h: number };
    storage: { filesStored: number };
  };
};

export type AdminUser = {
  id: string;
  role: UserRole;
  status: UserStatus;
  fullName?: string;
  email?: string;
  phone?: string;
  username?: string;
  timezone?: string;
  createdAt: string;
  lastLoginAt?: string;
  failedLoginAttempts: number;
  isLockedOut: boolean;
  mustChangePassword: boolean;
  createdByUserId?: string;
};

export type AdminUserListResponse = { data: { users: AdminUser[]; total: number } };

export type AdminUserDetailResponse = {
  data: {
    user: AdminUser;
    usage: {
      connectionsAsCaregiver: number;
      connectionsAsCareReceiver: number;
      taskCount: number;
      checkInCount: number;
    };
    recentActivity: { action: string; result: string; occurredAt: string }[];
    privacyNote: string;
  };
};

export type AuditLogResponse = {
  data: {
    entries: {
      id: string;
      action: string;
      result: string;
      actorRole: string;
      actorName?: string;
      targetType?: string;
      occurredAt: string;
    }[];
    total: number;
  };
};
