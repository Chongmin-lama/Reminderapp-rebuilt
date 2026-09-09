import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import {
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { fetchSecondaryHome } from "@/services/api/dashboard";
import { getUnreadCount } from "@/services/api/notifications";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import { rescheduleLocalTaskReminders } from "@/services/device/use-device-registration";
import { useAuth } from "@/services/auth/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * The care receiver's home screen — the first thing they see.
 *
 * Answers one question: what do I need to do next. Deliberately not a
 * dashboard: the Investigation Report's usability finding is that dense
 * analytics overwhelm this audience, so progress figures live on the separate
 * Progress screen and this one carries a single obvious action.
 */

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function todayHeading() {
  return new Date()
    .toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
    })
    .toUpperCase();
}

function localTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function SecondaryHomeScreen() {
  const { theme } = useAccessibility();
  const type = useScaledType();
  const { user } = useAuth();

  const loader = useCallback(async () => (await fetchSecondaryHome()).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh } =
    useApiResource(loader);

  const [unreadCount, setUnreadCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getUnreadCount()
        .then((response) => {
          if (!cancelled) setUnreadCount(response.data.unreadCount);
        })
        .catch(() => {});

      // Re-sync the phone's reminder schedule on every visit to this screen so
      // tasks created (or completed/missed) since the last visit are reflected.
      rescheduleLocalTaskReminders(user?.profile?.timezone || undefined).catch(
        () => {},
      );
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const firstName = data?.fullName?.split(" ")[0] || "there";
  const tasks = data?.tasks;
  const checkIn = data?.checkIn;

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: theme.colours.background }}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={theme.colours.accent}
          />
        }
      >
        <SecondaryPageHeader
          eyebrow={todayHeading()}
          title={`${greeting()}, ${firstName}`}
          subtitle={
            tasks
              ? tasks.remaining === 0
                ? "Everything is done for today. Well done."
                : `You have ${tasks.remaining} thing${tasks.remaining === 1 ? "" : "s"} left to do.`
              : undefined
          }
          actionIcon="notifications-outline"
          actionBadge={unreadCount}
          onAction={() => router.push("/secondary/notifications" as never)}
        />

        {isLoading ? (
          <LoadingState message="Loading your day…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : !data ? null : (
          <>
            {/* The single most important thing on the screen: what is next. */}
            {tasks?.nextUp ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Next task: ${tasks.nextUp.title}, due ${localTime(tasks.nextUp.dueAt)}`}
                onPress={() =>
                  router.push(`/secondary/task/${tasks.nextUp?.id}` as never)
                }
                className="mb-4 rounded-3xl p-6 active:opacity-85"
                style={{ backgroundColor: theme.colours.accent }}
              >
                <Text
                  className="font-bold uppercase tracking-[1.5px]"
                  style={{ ...type(13), color: `${theme.colours.onAccent}CC` }}
                >
                  Next for you
                </Text>
                <Text
                  className="mt-2 font-bold"
                  style={{ ...type(26, 1.3), color: theme.colours.onAccent }}
                >
                  {tasks.nextUp.title}
                </Text>
                <Text
                  className="mt-1"
                  style={{ ...type(17), color: `${theme.colours.onAccent}E6` }}
                >
                  By {localTime(tasks.nextUp.dueAt)}
                </Text>

                <View className="mt-4 flex-row items-center gap-2">
                  <Text
                    className="font-bold"
                    style={{ ...type(17), color: theme.colours.onAccent }}
                  >
                    Open this task
                  </Text>
                  <AppIcon
                    name="chevron-forward"
                    size={Math.round(20 * theme.scale)}
                    color={theme.colours.onAccent}
                  />
                </View>
              </Pressable>
            ) : tasks && tasks.missed > 0 ? (
              /* Missed tasks are why nextUp is empty. Enough with the green
                 "all done": tell the truth without making it a punishment. */
              <View
                className="mb-4 rounded-3xl p-6"
                style={{ backgroundColor: "#E7A23B" }}
              >
                <View className="flex-row items-center gap-3">
                  <AppIcon
                    name="alert-circle"
                    size={Math.round(40 * theme.scale)}
                    color="#1E2433"
                  />
                  <Text
                    className="flex-1 font-bold"
                    style={{ ...type(21), color: "#1E2433" }}
                  >
                    You missed {tasks.missed} task
                    {tasks.missed === 1 ? "" : "s"} today
                  </Text>
                </View>
                <Text
                  className="mt-3"
                  style={{ ...type(16), color: "#1E2433E6" }}
                >
                  That is okay. They are still listed in My tasks.
                </Text>
              </View>
            ) : tasks && tasks.total > 0 ? (
              <View
                className="mb-4 items-center rounded-3xl p-8"
                style={{ backgroundColor: theme.colours.success }}
              >
                <AppIcon
                  name="checkmark-circle"
                  size={Math.round(48 * theme.scale)}
                  color={theme.colours.onAccent}
                />
                <Text
                  className="mt-3 text-center font-bold"
                  style={{ ...type(22), color: theme.colours.onAccent }}
                >
                  All your tasks are done
                </Text>
              </View>
            ) : (
              <View
                className="mb-4 items-center rounded-3xl p-8"
                style={{ backgroundColor: theme.colours.surface }}
              >
                <AppIcon
                  name="checkmark-done"
                  size={Math.round(44 * theme.scale)}
                  color={theme.colours.accent}
                />
                <Text
                  className="mt-3 text-center font-bold"
                  style={{ ...type(21), color: theme.colours.text }}
                >
                  No tasks scheduled today
                </Text>
              </View>
            )}

            {tasks?.topTasks?.length ? (
              <View className="mb-4">
                <View className="mb-2 flex-row items-center justify-between">
                  <Text
                    className="font-bold"
                    style={{ ...type(19), color: theme.colours.text }}
                  >
                    Up next
                  </Text>
                  <Text style={{ ...type(14), color: theme.colours.mutedText }}>
                    {Math.min(tasks.topTasks.length, 3)} of {tasks.total} tasks
                  </Text>
                </View>
                {tasks.topTasks.map((task) => (
                  <Pressable
                    key={task.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${task.title || "Task"}, due ${localTime(task.dueAt)}`}
                    onPress={() =>
                      router.push(`/secondary/task/${task.id}` as never)
                    }
                    className="mb-2 flex-row items-center rounded-2xl border p-4 active:opacity-75"
                    style={{
                      backgroundColor: theme.colours.surface,
                      borderColor: theme.colours.border,
                    }}
                  >
                    <AppIcon
                      name="checkmark-circle"
                      size={Math.round(28 * theme.scale)}
                      color={theme.colours.accent}
                    />
                    <View className="ml-3 flex-1">
                      <Text
                        className="font-bold"
                        style={{ ...type(17), color: theme.colours.text }}
                      >
                        {task.title || "Task"}
                      </Text>
                      <Text
                        style={{ ...type(14), color: theme.colours.mutedText }}
                      >
                        {task.snoozedUntil
                          ? `Reminder at ${localTime(task.snoozedUntil)}`
                          : `Due by ${localTime(task.dueAt)}`}
                      </Text>
                    </View>
                    <AppIcon
                      name="chevron-forward"
                      size={Math.round(22 * theme.scale)}
                      color={theme.colours.text}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}

            {/* Check-in: either the prompt or the confirmation, never both. */}
            {checkIn?.done ? (
              <View
                className="mb-4 flex-row items-center gap-4 rounded-2xl p-5"
                style={{
                  backgroundColor: theme.colours.surface,
                  borderColor: theme.colours.success,
                  borderWidth: 2,
                }}
              >
                <AppIcon
                  name="checkmark-circle"
                  size={Math.round(32 * theme.scale)}
                  color={theme.colours.success}
                />
                <View className="flex-1">
                  <Text
                    className="font-bold"
                    style={{ ...type(18), color: theme.colours.text }}
                  >
                    You checked in today
                  </Text>
                  <Text
                    className="mt-0.5"
                    style={{ ...type(15), color: theme.colours.mutedText }}
                  >
                    {checkIn.currentStreakDays} day
                    {checkIn.currentStreakDays === 1 ? "" : "s"} streak
                  </Text>
                </View>
              </View>
            ) : (
              <View className="mb-4">
                <LargeActionButton
                  label="Do my daily check-in"
                  icon="heart"
                  onPress={() => router.push("/secondary/check-in" as never)}
                />
              </View>
            )}

            {/* One quiet progress line. Not a dashboard. */}
            <View
              className="mb-4 flex-row items-center justify-between rounded-2xl p-5"
              style={{
                backgroundColor: theme.colours.surface,
                borderColor: theme.colours.border,
                borderWidth: 1,
              }}
            >
              <Text style={{ ...type(17), color: theme.colours.text }}>
                Today so far
              </Text>
              <Text
                className="font-bold"
                style={{ ...type(20), color: theme.colours.accent }}
              >
                {tasks?.completed ?? 0} of {tasks?.total ?? 0} done
              </Text>
            </View>

            <LargeActionButton
              label="See all my tasks"
              icon="checkmark-done"
              variant="secondary"
              onPress={() => router.push("/secondary/tasks" as never)}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
