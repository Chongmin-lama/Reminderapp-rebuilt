import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  primaryColors,
} from "@/components/primary/primary-ui";
import { fetchCaregiverDashboard } from "@/services/api/dashboard";
import { listCheckIns } from "@/services/api/check-ins";
import { useApiResource } from "@/hooks/use-api-resource";
import type { CheckIn, CheckInAnswers, PersonSummary } from "@/types/api";

/**
 * Check-in status and recent history for one care receiver.
 *
 * Replaced a screen that hardcoded "Ram is checked in" and a fixed set of
 * answers. It now reads the real record, and — importantly — respects the
 * reflection privacy rules: a note the person kept private is shown as withheld
 * rather than omitted, so the caregiver knows a note exists without seeing it.
 */

const ANSWER_LABELS: Record<string, Record<string, string>> = {
  mood: { very_good: "Very good", good: "Good", okay: "Okay", low: "Low", very_low: "Very low" },
  energy: { high: "High", normal: "Normal", low: "Low" },
  sleep: { good: "Good", average: "Average", poor: "Poor" },
  stress: {
    not_stressed: "Not stressed",
    slightly_stressed: "Slightly stressed",
    very_stressed: "Very stressed",
  },
  activities: {
    completed: "Completed",
    partially_completed: "Partly completed",
    not_completed: "Not completed",
  },
};

const ANSWER_ROWS: [keyof CheckInAnswers, string, Parameters<typeof AppIcon>[0]["name"]][] = [
  ["mood", "Mood", "happy"],
  ["energy", "Energy", "flash"],
  ["sleep", "Sleep", "moon-outline"],
  ["stress", "Stress", "leaf"],
  ["activities", "Daily activities", "checkmark-done"],
];

function formatTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function formatDay(localDate: string) {
  return new Date(`${localDate}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default function PrimaryCheckInStatusScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();

  const loader = useCallback(async () => {
    const dashboard = (await fetchCaregiverDashboard()).data;

    // Without an explicit person, show the first one who needs attention, then
    // fall back to the first connected person.
    const person: PersonSummary | undefined = id
      ? dashboard.people.find((item) => item.secondaryUser.id === id)
      : dashboard.people.find((item) => item.needsAttention) || dashboard.people[0];

    if (!person) return { person: null, history: [] as CheckIn[] };

    const history = (
      await listCheckIns({ secondaryUserId: person.secondaryUser.id, limit: 14 })
    ).data.checkIns;

    return { person, history };
  }, [id]);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const person = data?.person;
  const checkIn = person?.checkIn;
  const today = data?.history?.[0];
  const firstName = person?.secondaryUser.fullName?.split(" ")[0] || "They";

  const state = checkIn?.withheld
    ? "withheld"
    : checkIn?.todayState === "submitted"
      ? "done"
      : checkIn?.todayState === "missed"
        ? "missed"
        : "waiting";

  const banner = {
    done: { tone: "bg-brand-success", icon: "checkmark-circle" as const, title: "Checked in today" },
    missed: { tone: "bg-brand-error", icon: "alert-circle" as const, title: "No check-in today" },
    waiting: { tone: "bg-[#6B7B80]", icon: "time" as const, title: "Check-in not due yet" },
    withheld: { tone: "bg-[#6B7B80]", icon: "lock-closed" as const, title: "Not shared with you" },
  }[state];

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
          eyebrow="DAILY CHECK-IN"
          title={person ? `${firstName}'s check-in` : "Check-in"}
          subtitle={person?.localDate ? formatDay(person.localDate) : undefined}
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading check-in status…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !person ? (
          <EmptyState
            icon="person-add-outline"
            title="No one connected yet"
            message="Add the person you support to see their daily check-ins."
            action={
              <PrimaryButton
                label="Add a care receiver"
                icon="person-add-outline"
                onPress={() => router.push("/primary/add-secondary" as never)}
              />
            }
          />
        ) : (
          <>
            <PrimaryCard className="overflow-hidden p-0">
              <View className={`items-center p-6 ${banner.tone}`}>
                <View className="h-16 w-16 items-center justify-center rounded-full bg-white/20">
                  <AppIcon name={banner.icon} size={34} color={primaryColors.white} />
                </View>
                <Text className="mt-3 text-xl font-bold text-white">{banner.title}</Text>

                {state === "done" ? (
                  <Text className="mt-1 text-sm text-white/85">
                    Completed at {formatTime(checkIn?.submittedAt)}
                  </Text>
                ) : state === "missed" ? (
                  <Text className="mt-1 text-center text-sm text-white/85">
                    Expected earlier today. You were sent an alert.
                  </Text>
                ) : state === "waiting" ? (
                  <Text className="mt-1 text-sm text-white/85">
                    Due at {formatTime(checkIn?.dueAt)}
                  </Text>
                ) : (
                  <Text className="mt-1 text-center text-sm text-white/85">
                    {firstName} has chosen not to share check-in details.
                  </Text>
                )}
              </View>

              {state !== "withheld" ? (
                <View className="flex-row justify-around border-t border-slate-100 p-4">
                  <View className="items-center">
                    <Text className="text-2xl font-bold text-brand-navy">
                      {checkIn?.currentStreakDays ?? 0}
                    </Text>
                    <Text className="text-xs font-semibold uppercase text-[#687572]">
                      Day streak
                    </Text>
                  </View>
                  <View className="items-center">
                    <Text className="text-2xl font-bold text-brand-navy">
                      {checkIn?.missedInLast30Days ?? 0}
                    </Text>
                    <Text className="text-xs font-semibold uppercase text-[#687572]">
                      Missed (30 d)
                    </Text>
                  </View>
                  <View className="items-center">
                    <Text className="text-2xl font-bold text-brand-navy">
                      {checkIn?.lastCheckInLocalDate
                        ? formatDay(checkIn.lastCheckInLocalDate).split(",")[0]
                        : "—"}
                    </Text>
                    <Text className="text-xs font-semibold uppercase text-[#687572]">Last</Text>
                  </View>
                </View>
              ) : null}
            </PrimaryCard>

            {/* Today's answers, when shared and submitted. */}
            {state === "done" && today?.answers ? (
              <PrimaryCard>
                <Text className="mb-3 text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                  What {firstName} shared today
                </Text>

                {ANSWER_ROWS.map(([field, label, icon]) => {
                  const value = today.answers?.[field];
                  if (!value) return null;

                  return (
                    <View
                      key={field}
                      className="flex-row items-center gap-3 border-b border-slate-100 py-3 last:border-b-0"
                    >
                      <View className="h-9 w-9 items-center justify-center rounded-full bg-brand-aqua">
                        <AppIcon name={icon} size={18} color={primaryColors.navy} />
                      </View>
                      <Text className="flex-1 text-base text-[#4E5668]">{label}</Text>
                      <Text className="text-base font-semibold text-brand-text">
                        {ANSWER_LABELS[field]?.[value] || value}
                      </Text>
                    </View>
                  );
                })}

                {/* Privacy: a withheld note is acknowledged, never shown. */}
                {today.reflection ? (
                  <View className="mt-4 rounded-xl bg-brand-aqua/50 p-4">
                    <Text className="text-xs font-bold uppercase tracking-[1px] text-brand-navy">
                      {today.reflection.withheld ? "Private note" : "Their note"}
                    </Text>
                    {today.reflection.withheld ? (
                      <Text className="mt-1 text-sm italic leading-5 text-[#687572]">
                        {firstName} wrote a note today and kept it private.
                      </Text>
                    ) : (
                      <Text className="mt-1 text-base italic leading-6 text-brand-text">
                        “{today.reflection.text}”
                      </Text>
                    )}
                  </View>
                ) : null}
              </PrimaryCard>
            ) : null}

            {/* Recent history strip. */}
            {data.history.length > 1 ? (
              <PrimaryCard>
                <Text className="mb-3 text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                  Last two weeks
                </Text>

                <View className="flex-row flex-wrap gap-2">
                  {[...data.history].reverse().map((entry) => {
                    const tone =
                      entry.state === "submitted"
                        ? "bg-brand-success"
                        : entry.state === "missed"
                          ? "bg-brand-error"
                          : "bg-slate-200";

                    return (
                      <View key={entry.id} className="items-center" style={{ width: 44 }}>
                        <View className={`h-9 w-9 rounded-lg ${tone}`} />
                        <Text className="mt-1 text-[10px] text-[#687572]">
                          {entry.localDate.slice(8)}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <View className="mt-4 flex-row gap-4">
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-3 w-3 rounded bg-brand-success" />
                    <Text className="text-xs text-[#687572]">Checked in</Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-3 w-3 rounded bg-brand-error" />
                    <Text className="text-xs text-[#687572]">Missed</Text>
                  </View>
                </View>
              </PrimaryCard>
            ) : null}

            <PrimaryButton
              label="View full report"
              icon="document-text-outline"
              variant="secondary"
              onPress={() => router.push("/primary/reports" as never)}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
