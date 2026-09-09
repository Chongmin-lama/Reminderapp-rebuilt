import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ApiClientError } from "@/services/api/client";
import { listOccurrences, snoozeOccurrence } from "@/services/api/tasks";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import {
  dismissAllSystemNotifications,
  resetActiveReminderRoute,
  scheduleLocalSnoozeReminder,
} from "@/services/device/use-device-registration";

/**
 * Full-screen reminder takeover for the care receiver.
 *
 * When an alert for a task arrives while the app is running, this screen covers
 * the whole phone like a call screen instead of relying on a banner: the task,
 * a big "Open task" action, a one-tap snooze, and a quiet close. iOS/Android
 * system banners are dismissed the moment it appears so there is no double
 * alert, and the voice reminder still plays through the notification handler.
 */

export default function SecondaryReminderAlertScreen() {
  const params = useLocalSearchParams<{
    taskOccurrenceId?: string;
    title?: string;
    body?: string;
  }>();
  const { theme } = useAccessibility();
  const type = useScaledType();
  const { user } = useAuth();

  const taskOccurrenceId = params.taskOccurrenceId;
  const [stillScheduled, setStillScheduled] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");

  // Take over from the system banners immediately, and check the task is still
  // waiting: if it was already done or missed while this opened, only allow a
  // close instead of a misleading "Open task".
  useEffect(() => {
    let cancelled = false;
    dismissAllSystemNotifications().catch(() => {});
    if (!taskOccurrenceId) {
      setIsChecking(false);
      return () => {
        cancelled = true;
      };
    }
    (async () => {
      try {
        const today = todayLocalDate(user?.profile?.timezone || "Asia/Kathmandu");
        const { data } = await listOccurrences({ localDate: today });
        const match = data.occurrences.find((item) => item.id === taskOccurrenceId);
        setStillScheduled(Boolean(match && match.state === "scheduled"));
      } catch {
        setStillScheduled(true);
      } finally {
        if (!cancelled) setIsChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [taskOccurrenceId]);

function goHome() {
  // The overlay is usually pushed over an existing screen, but it can also
  // replace the root when the app was opened by the alert itself. Backing out
  // of an empty stack is not a handled action, so fall back to the home tab.
  if (router.canGoBack()) router.back();
  else router.replace("/secondary" as never);
}

const goToTask = () => {
  resetActiveReminderRoute();
  if (!taskOccurrenceId) {
    goHome();
    return;
  }
  router.replace(`/secondary/task/${taskOccurrenceId}` as never);
};

  const snoozeThirty = async () => {
    if (!taskOccurrenceId || isSubmitting) return;
    setIsSubmitting(true);
    setActionError("");
    try {
      const response = await snoozeOccurrence(taskOccurrenceId, 30);
      await scheduleLocalSnoozeReminder({
        id: taskOccurrenceId,
        title: params.title || "Careminder reminder",
        snoozedUntil: response.data.occurrence.snoozedUntil,
      });
      resetActiveReminderRoute();
      router.replace("/secondary/(tabs)/tasks" as never);
    } catch (caught) {
      setIsSubmitting(false);
      setActionError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not snooze that right now.",
      );
    }
  };

const close = () => {
  resetActiveReminderRoute();
  goHome();
};

  return (
    <SafeAreaView
      className="flex-1"
      edges={["top", "bottom", "left", "right"]}
      style={{ backgroundColor: theme.colours.accent }}
    >
      <View className="flex-1 justify-center px-8">
        <View className="items-center">
          <View className="mb-7 h-24 w-24 items-center justify-center rounded-full bg-white/15">
            <AppIcon name="notifications-outline" size={52} color="#FFFFFF" />
          </View>

          <Text
            className="text-center font-semibold uppercase"
            style={{ color: "#FFFFFFB3", ...type(12), letterSpacing: 3 }}
          >
            Reminder
          </Text>

          <Text
            className="mt-4 text-center font-bold leading-snug"
            style={{ color: "#FFFFFF", ...type(30) }}
          >
            {params.title || "Reminder"}
          </Text>

          {params.body ? (
            <Text
              className="mt-5 text-center leading-8"
              style={{ color: "#FFFFFFD9", ...type(18) }}
            >
              {params.body}
            </Text>
          ) : null}
        </View>

        {actionError ? (
          <View className="mt-8 rounded-2xl bg-white/15 px-4 py-3">
            <Text
              className="text-center font-semibold"
              style={{ color: "#FFE3E0", ...type(15) }}
            >
              {actionError}
            </Text>
          </View>
        ) : null}

        <View className="mt-14 w-full gap-4">
          {isChecking ? null : stillScheduled ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={goToTask}
                className="w-full items-center justify-center rounded-3xl bg-white py-4 active:opacity-90"
                style={{ minHeight: theme.minTouchTarget }}
              >
                <Text
                  className="font-bold"
                  style={{ color: theme.colours.accent, ...type(20) }}
                >
                  Open task
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={snoozeThirty}
                disabled={isSubmitting}
                className="w-full items-center justify-center rounded-3xl border-2 border-white/60 py-4 active:opacity-80"
                style={{ minHeight: theme.minTouchTarget }}
              >
                <Text
                  className="font-bold"
                  style={{ color: "#FFFFFF", ...type(18) }}
                >
                  {isSubmitting ? "Snoozing…" : "Snooze 30 minutes"}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={close}
                className="w-full items-center justify-center py-3 active:opacity-70"
                style={{ minHeight: theme.minTouchTarget }}
              >
                <Text
                  className="font-semibold"
                  style={{ color: "#FFFFFFD9", ...type(16) }}
                >
                  Close
                </Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={close}
              className="w-full items-center justify-center rounded-3xl bg-white py-4 active:opacity-90"
              style={{ minHeight: theme.minTouchTarget }}
            >
              <Text
                className="font-bold"
                style={{ color: theme.colours.accent, ...type(20) }}
              >
                Close
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}