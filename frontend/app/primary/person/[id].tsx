import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  primaryColors,
} from "@/components/primary/primary-ui";
import { listConnections } from "@/services/api/care-connections";
import { fetchCaregiverDashboard } from "@/services/api/dashboard";
import { listOccurrences } from "@/services/api/tasks";
import { todayLocalDate } from "@/utils/local-date";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * One care receiver's detail view.
 *
 * Combines the dashboard summary, the connection record and today's
 * occurrences, and is careful to distinguish "nothing happened" from "not
 * shared with you" — a caregiver reading a zero should know which it is.
 */

function localTime(value?: string) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function minuteToTime(minute?: number) {
  if (minute === undefined) return "—";
  const hours24 = Math.floor(minute / 60);
  const suffix = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minute % 60).padStart(2, "0")} ${suffix}`;
}

function Stat({ value, label, tone = "navy" }: { value: string | number; label: string; tone?: string }) {
  const colour = {
    navy: "text-brand-navy",
    good: "text-brand-success",
    bad: "text-brand-error",
  }[tone] || "text-brand-navy";

  return (
    <View className="flex-1 items-center">
      <Text className={`text-2xl font-bold ${colour}`}>{value}</Text>
      <Text className="mt-0.5 text-center text-[10px] font-semibold uppercase tracking-[0.6px] text-[#687572]">
        {label}
      </Text>
    </View>
  );
}

export default function PrimaryPersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const loader = useCallback(async () => {
    const [dashboard, connections] = await Promise.all([
      fetchCaregiverDashboard(),
      listConnections(),
    ]);

    const connection =
      connections.data.connections.find((item) => item.secondaryUser?.id === id) ||
      null;
    const timeZone =
      connection?.secondaryUser?.timezone || "Asia/Kathmandu";

    const occurrences = await listOccurrences({
      assignedToUserId: id,
      localDate: todayLocalDate(timeZone),
    }).catch(() => ({ data: { occurrences: [], total: 0 } }));

    return {
      person: dashboard.data.people.find((item) => item.secondaryUser.id === id) || null,
      connection,
      occurrences: occurrences.data.occurrences,
    };
  }, [id]);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const person = data?.person;
  const connection = data?.connection;
  const firstName = person?.secondaryUser.fullName?.split(" ")[0] || "They";

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor="#123F4A" />
        }
      >
        <PrimaryHeader
          eyebrow={connection?.relationshipLabel?.toUpperCase() || "CARE RECEIVER"}
          title={person?.secondaryUser.fullName || "Care receiver"}
          subtitle={
            connection?.careRole === "supporter"
              ? "You are an additional caregiver for this person."
              : undefined
          }
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading their details…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !person ? (
          <EmptyState
            title="Not available"
            message="This connection may have been paused or removed."
          />
        ) : (
          <>
            <PrimaryCard>
              <Text className="mb-3 text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Today
              </Text>

              {person.tasks?.withheld ? (
                <Text className="text-sm text-[#687572]">
                  {firstName} has not shared task activity with you.
                </Text>
              ) : (
                <View className="flex-row">
                  <Stat value={person.tasks?.completed ?? 0} label="Done" tone="good" />
                  <Stat value={person.tasks?.pending ?? 0} label="Pending" />
                  <Stat
                    value={person.tasks?.missed ?? 0}
                    label="Missed"
                    tone={(person.tasks?.missed ?? 0) > 0 ? "bad" : "navy"}
                  />
                  <Stat
                    value={
                      person.tasks?.completionRate === null ||
                      person.tasks?.completionRate === undefined
                        ? "—"
                        : `${Math.round(person.tasks.completionRate * 100)}%`
                    }
                    label="Rate"
                  />
                </View>
              )}
            </PrimaryCard>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/primary/check-in-status?id=${id}` as never)}
              className="active:opacity-80"
            >
              <PrimaryCard>
                <View className="flex-row items-center gap-3">
                  <View className="h-11 w-11 items-center justify-center rounded-full bg-brand-aqua">
                    <AppIcon name="heart" size={22} color={primaryColors.navy} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-semibold text-brand-text">Daily check-in</Text>
                    <Text className="mt-0.5 text-sm text-[#4E5668]">
                      {person.checkIn?.withheld
                        ? "Not shared with you"
                        : person.checkIn?.todayState === "submitted"
                          ? `Checked in at ${localTime(person.checkIn.submittedAt)}`
                          : person.checkIn?.todayState === "missed"
                            ? "No check-in today"
                            : `Due at ${minuteToTime(person.checkIn?.scheduledTimeMinute)}`}
                    </Text>
                    {!person.checkIn?.withheld ? (
                      <Text className="mt-0.5 text-xs text-[#687572]">
                        {person.checkIn?.currentStreakDays ?? 0} day streak ·{" "}
                        {person.checkIn?.missedInLast30Days ?? 0} missed in 30 days
                      </Text>
                    ) : null}
                  </View>
                  <AppIcon name="chevron-forward" size={21} color={primaryColors.navy} />
                </View>
              </PrimaryCard>
            </Pressable>

            {person.activityAlerts.map((alert) => (
              <View key={alert.id} className="rounded-2xl bg-brand-warning/15 p-4">
                <Text className="text-xs font-bold uppercase tracking-[1px] text-brand-navy">
                  Activity pattern
                </Text>
                <Text className="mt-1 text-sm font-semibold text-brand-text">{alert.summary}</Text>
                <Text className="mt-1 text-xs leading-4 text-[#687572]">{alert.disclaimer}</Text>
              </View>
            ))}

            {data.occurrences.length ? (
              <PrimaryCard>
                <Text className="mb-2 text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                  Today&apos;s tasks
                </Text>
                {data.occurrences.map((occurrence) => (
                  <Pressable
                    key={occurrence.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${occurrence.title}`}
                    onPress={() =>
                      router.push(`/primary/edit-task?id=${occurrence.taskId}` as never)
                    }
                    className="flex-row items-center gap-3 border-b border-slate-100 py-3 active:opacity-70"
                  >
                    <AppIcon
                      name={
                        occurrence.state === "completed"
                          ? "checkmark-circle"
                          : occurrence.state === "missed"
                            ? "close-circle"
                            : "time"
                      }
                      size={20}
                      color={
                        occurrence.state === "completed"
                          ? "#2E7D5B"
                          : occurrence.state === "missed"
                            ? "#B4423A"
                            : primaryColors.navy
                      }
                    />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-brand-text">
                        {occurrence.title}
                      </Text>
                      <Text className="text-xs text-[#687572]">
                        {localTime(occurrence.scheduledStartAt)}
                      </Text>
                    </View>
                    <AppIcon name="create-outline" size={18} color="#7A8190" />
                  </Pressable>
                ))}
              </PrimaryCard>
            ) : null}

            <PrimaryButton
              label="Assign a task"
              icon="add"
              onPress={() => router.push("/primary/create-task" as never)}
            />
            <PrimaryButton
              label="View their report"
              icon="document-text-outline"
              variant="secondary"
              onPress={() => router.push("/primary/reports" as never)}
            />
            <PrimaryButton
              label="Sign-in details"
              icon="key-outline"
              variant="secondary"
              onPress={() =>
                router.push(`/primary/secondary-login-details?id=${id}` as never)
              }
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
