import { useEffect } from "react";
import { router } from "expo-router";
import * as Application from "expo-application";
import * as Device from "expo-device";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { registerDevice } from "@/services/api/devices";
import { listOccurrences } from "@/services/api/tasks";
import { fileUrl, fileAuthHeaders } from "@/services/api/files";
import { getVoiceReminder } from "@/services/api/voice-reminders";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import type { TaskOccurrence } from "@/types/api";

/**
 * Registers this installation once the user is signed in.
 *
 * A device row is what push notifications are addressed to and what
 * accessibility settings are stored against, so registration has to happen
 * before either can work. It runs once per session and fails quietly: a person
 * who cannot register should still be able to use the app.
 */

const INSTALLATION_KEY = "carecheck.installationId";
type NotificationsModule = typeof import("expo-notifications");
let notificationsModule: NotificationsModule | null = null;

// Keep a reference to the voice player so garbage collection does not stop it.
let activeVoicePlayer: { play: () => void; remove: () => void } | null = null;

// The occurrence id whose full-screen reminder is currently on screen, so
// overlapping notifications replace rather than stack over it.
let activeReminderOccurrenceId: string | null = null;

/** Forget the current full-screen reminder (call when leaving that screen). */
export function resetActiveReminderRoute() {
  activeReminderOccurrenceId = null;
}

/** Hide every notification iconically held by this app (banners/list entry). */
export async function dismissAllSystemNotifications() {
  const Notifications = await loadNotifications();
  await Notifications.dismissAllNotificationsAsync();
}

async function loadNotifications() {
  notificationsModule ??= await import("expo-notifications");
  return notificationsModule;
}

/**
 * Best-effort download of a task's recorded voice reminder to the cache, so a
 * due-time notification can play it. Returns the local URI or null when the
 * task has no voice reminder (or the download failed).
 */
async function cacheVoiceReminder(occurrence: TaskOccurrence): Promise<string | null> {
  try {
    const { data } = await getVoiceReminder(occurrence.taskId);
    const asset = data.voiceReminder;
    if (!asset) return null;

    const localUri = `${FileSystem.cacheDirectory}voice-${occurrence.id}${asset.mimeType?.includes("mp4") ? ".m4a" : ".mp4"}`;

    // Re-syncing the schedule runs often; do not re-download a voice that is
    // already cached.
    const existing = await FileSystem.getInfoAsync(localUri);
    if (existing.exists) return localUri;

    const headers = await fileAuthHeaders();
    const result = await FileSystem.downloadAsync(fileUrl(asset.id), localUri, {
      headers: headers as Record<string, string>,
    });
    if (!result?.uri || result.status >= 400) return null;
    return result.uri;
  } catch {
    return null;
  }
}

async function playVoiceReminder(fileUri: string | undefined) {
  if (!fileUri || fileUri.startsWith("content://")) return false;
  try {
    const Audio = await import("expo-audio");
    await Audio.setAudioModeAsync({ playsInSilentMode: true });
    activeVoicePlayer?.remove();
    const player = Audio.createAudioPlayer(fileUri);
    player.play();
    activeVoicePlayer = player;
    return true;
  } catch {
    return false;
  }
}

export async function scheduleLocalSnoozeReminder({
  id: occurrenceId,
  title,
  snoozedUntil,
}: Pick<TaskOccurrence, "id" | "title" | "snoozedUntil">) {
  if (!snoozedUntil) return;
  const Notifications = await loadNotifications();

  const date = new Date(snoozedUntil);
  if (date.getTime() <= Date.now()) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: title || "Careminder reminder",
      body: "Your snoozed reminder is due now.",
      data: { taskOccurrenceId: occurrenceId, snoozed: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      ...(Platform.OS === "android" ? { channelId: "carecheck" } : {}),
    },
  });
}

async function scheduleLocalTaskReminders(
  occurrences: TaskOccurrence[],
  now = Date.now(),
) {
  const Notifications = await loadNotifications();
  await Notifications.cancelAllScheduledNotificationsAsync();

  for (const occurrence of occurrences) {
    if (occurrence.state !== "scheduled") continue;

    const voicePath = await cacheVoiceReminder(occurrence);
    const reminderData = {
      taskOccurrenceId: occurrence.id,
      ...(voicePath ? { voicePath } : {}),
    };

    const reminders = [
      {
        date: new Date(occurrence.snoozedUntil || occurrence.scheduledStartAt),
        body: occurrence.snoozedUntil
          ? "Your reminder was snoozed. It is time now."
          : "It is time to start this task.",
      },
      {
        date: new Date(occurrence.dueAt),
        body: "This task is due now and may be marked missed if it is not completed.",
      },
    ];

    for (const reminder of reminders) {
      if (reminder.date.getTime() <= now) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: occurrence.title || "Careminder reminder",
          body: reminder.body,
          data: reminderData,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.date,
          ...(Platform.OS === "android" ? { channelId: "carecheck" } : {}),
        },
      });
    }
  }
}

/**
 * Refreshes the local reminder schedule from today's occurrences.
 *
 * Scheduling only happens for occurrences the phone knew about at the time of
 * the call, so this must be re-run (e.g. when the home screen regains focus)
 * for tasks created after the device registered. Idempotent: it cancels the
 * existing schedule and rebuilds it from current data.
 */
export async function rescheduleLocalTaskReminders(timeZone?: string) {
  if (Platform.OS === "web") return;
  const today = timeZone ? todayLocalDate(timeZone) : new Date().toISOString().slice(0, 10);
  const response = await listOccurrences({ localDate: today });
  await scheduleLocalTaskReminders(response.data.occurrences);
}

export async function getInstallationId(): Promise<string> {
  if (Platform.OS === "web") return "web-installation-placeholder";

  const stored = await SecureStore.getItemAsync(INSTALLATION_KEY);
  if (stored) return stored;

  // A locally generated id is used rather than a hardware identifier: the
  // report's privacy stance is to collect only what is required, and a random
  // per-install value is enough to address a device.
  const generated = `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  await SecureStore.setItemAsync(INSTALLATION_KEY, generated);
  return generated;
}

export function useDeviceRegistration() {
  const { status, role, user } = useAuth();

  useEffect(() => {
    if (status !== "authenticated") return;

    let cancelled = false;
    let receivedSubscription: { remove: () => void } | null = null;

    (async () => {
      try {
        const runningInExpoGo =
          Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
        const Notifications = await loadNotifications();

        Notifications.setNotificationHandler({
          handleNotification: async (notification) => {
            const data = notification.request.content.data as Record<string, unknown> | undefined;
            const voicePath = typeof data?.voicePath === "string" ? data.voicePath : undefined;
            const playingVoice = await playVoiceReminder(voicePath);
            return {
              shouldShowBanner: true,
              shouldShowList: true,
              shouldPlaySound: !playingVoice,
              shouldSetBadge: true,
            };
          },
        });

        // Full-screen takeover on the care receiver's phone: a reminder that
        // needs them shows an overlay instead of just a banner. Replaces the
        // current screen so several reminders cannot stack over each other.
        if (role === "secondary") {
          receivedSubscription = Notifications.addNotificationReceivedListener(
            (notification) => {
              const data = notification.request.content.data as
                | Record<string, unknown>
                | undefined;
              const taskOccurrenceId =
                typeof data?.taskOccurrenceId === "string"
                  ? data.taskOccurrenceId
                  : undefined;
              if (!taskOccurrenceId) return;
              if (taskOccurrenceId === activeReminderOccurrenceId) return;
              activeReminderOccurrenceId = taskOccurrenceId;
              router.replace({
                pathname: "/secondary/reminder-alert",
                params: {
                  taskOccurrenceId,
                  title: notification.request.content.title || "Careminder reminder",
                  body: notification.request.content.body || undefined,
                },
              } as never);
            },
          );
          if (cancelled) receivedSubscription.remove();
        }

        if (Platform.OS === "android") {
          await Notifications.setNotificationChannelAsync("carecheck", {
            name: "Careminder reminders",
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
          });
        }

        const permissions = await Notifications.getPermissionsAsync();
        let granted = permissions.granted;
        if (!granted) {
          const requested = await Notifications.requestPermissionsAsync();
          granted = requested.granted;
        }

        const installationId = await getInstallationId();
        if (cancelled) return;

        let expoPushToken: string | undefined;
        if (granted && Device.isDevice && !runningInExpoGo) {
          const projectId =
            Constants.expoConfig?.extra?.eas?.projectId ||
            Constants.easConfig?.projectId;
          if (projectId) {
            expoPushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
          }
        }

        await registerDevice({
          installationId,
          platform: Platform.OS === "ios" ? "ios" : "android",
          deviceName: Device.modelName || Device.deviceName || Application.applicationName || undefined,
          manufacturer: Device.manufacturer || undefined,
          modelName: Device.modelName || undefined,
          osName: Device.osName || Platform.OS,
          osVersion: Device.osVersion || undefined,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
          appVersion: Application.nativeApplicationVersion || undefined,
          expoPushToken,
        });

        if (role === "secondary" && granted) {
          await rescheduleLocalTaskReminders(
            user?.profile?.timezone || undefined,
          );
        }
      } catch {
        // Registration is best-effort. Losing it costs push notifications, not
        // access to the app.
      }
    })();

    return () => {
      cancelled = true;
      receivedSubscription?.remove();
    };
  }, [role, status]);
}
