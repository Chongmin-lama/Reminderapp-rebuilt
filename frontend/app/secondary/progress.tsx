import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { fetchReport } from "@/services/api/reports";
import { listCheckIns } from "@/services/api/check-ins";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import { useApiResource } from "@/hooks/use-api-resource";
import type { CheckIn } from "@/types/api";

const MOOD_SCORE: Record<string, number> = {
  very_good: 5,
  good: 4,
  okay: 3,
  low: 2,
  very_low: 1,
};

const MOOD_LABEL: Record<number, string> = {
  5: "Very good",
  4: "Good",
  3: "Okay",
  2: "Low",
  1: "Very low",
};

function moodAverage(checkIns: CheckIn[]): string {
  const submitted = checkIns.filter(
    (c) => c.state === "submitted" && c.answers?.mood,
  );
  if (!submitted.length) return "—";
  const avg =
    submitted.reduce((sum, c) => sum + (MOOD_SCORE[c.answers!.mood!] ?? 3), 0) /
    submitted.length;
  return MOOD_LABEL[Math.round(avg)] ?? "Okay";
}

function sleepLabel(checkIns: CheckIn[]): string {
  const submitted = checkIns.filter(
    (c) => c.state === "submitted" && c.answers?.sleep,
  );
  if (!submitted.length) return "—";
  const counts: Record<string, number> = {};
  for (const c of submitted) {
    const key = c.answers!.sleep!;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  return { good: "mostly good", average: "mostly average", poor: "mostly poor" }[dominant] ?? dominant;
}

export default function SecondaryProgressScreen() {
  const { theme } = useAccessibility();
  const type = useScaledType();

  const loader = useCallback(async () => {
    const [reportResult, historyResult] = await Promise.all([
      fetchReport({ period: "weekly" }).catch(() => null),
      listCheckIns({ limit: 7 }),
    ]);

    return {
      report: reportResult?.data.report ?? null,
      checkIns: historyResult.data.checkIns,
    };
  }, []);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const report = data?.report;
  const checkIns = data?.checkIns ?? [];
  const submittedThisWeek = checkIns.filter((c) => c.state === "submitted").length;
  const completionRate = report?.tasks.completionRate;

  // Build bar chart data from daily breakdown (last 7 days).
  const barData: number[] =
    report?.dailyBreakdown.slice(-7).map((day) =>
      day.tasks.completionRate !== null ? Math.round(day.tasks.completionRate * 100) : 0,
    ) ?? checkIns.map(() => 0);

  const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: theme.colours.background }}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 12 }}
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
          showBack
          eyebrow="WEEKLY PROGRESS"
          title="How you are doing"
          subtitle="A simple view of your tasks and check-ins this week."
        />

        {isLoading ? (
          <LoadingState message="Loading your progress…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : (
          <>
            {/* Stat cards */}
            <View className="flex-row gap-3">
              <View
                className="flex-1 items-center rounded-2xl p-4"
                style={{ backgroundColor: theme.colours.surface }}
              >
                <Text style={{ ...type(28), color: theme.colours.success, fontWeight: "700" }}>
                  {completionRate !== null && completionRate !== undefined
                    ? `${Math.round(completionRate * 100)}%`
                    : "—"}
                </Text>
                <Text
                  className="text-center"
                  style={{ ...type(12), color: theme.colours.mutedText, fontWeight: "700" }}
                >
                  Tasks done
                </Text>
              </View>
              <View
                className="flex-1 items-center rounded-2xl p-4"
                style={{ backgroundColor: theme.colours.surface }}
              >
                <Text style={{ ...type(28), color: theme.colours.accent, fontWeight: "700" }}>
                  {report?.checkIns.currentStreakDays ?? 0}
                </Text>
                <Text
                  className="text-center"
                  style={{ ...type(12), color: theme.colours.mutedText, fontWeight: "700" }}
                >
                  Check-in streak
                </Text>
              </View>
              <View
                className="flex-1 items-center rounded-2xl p-4"
                style={{ backgroundColor: theme.colours.surface }}
              >
                <Text style={{ ...type(28), color: theme.colours.accent, fontWeight: "700" }}>
                  {report?.tasks.completed ?? 0}
                </Text>
                <Text
                  className="text-center"
                  style={{ ...type(12), color: theme.colours.mutedText, fontWeight: "700" }}
                >
                  Tasks done
                </Text>
              </View>
            </View>

            {/* Bar chart */}
            {barData.length > 0 ? (
              <>
                <Text
                  className="mt-1"
                  style={{ ...type(14), color: theme.colours.accent, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.5 }}
                >
                  Task completion
                </Text>
                <View
                  className="rounded-2xl p-4"
                  style={{ backgroundColor: theme.colours.surface }}
                >
                  <View className="h-40 flex-row items-end justify-between gap-2">
                    {barData.map((height, index) => (
                      <View key={index} className="flex-1 items-center gap-2">
                        <View
                          className="w-full justify-end overflow-hidden rounded-xl"
                          style={{ height: 112, backgroundColor: theme.colours.background }}
                        >
                          <View
                            className="w-full rounded-xl"
                            style={{
                              height: `${height}%`,
                              backgroundColor: theme.colours.accent,
                            }}
                          />
                        </View>
                        <Text style={{ ...type(11), color: theme.colours.mutedText, fontWeight: "700" }}>
                          {DAY_LABELS[index]}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </>
            ) : null}

            {/* Check-in summary */}
            <Text
              className="mt-1"
              style={{ ...type(14), color: theme.colours.accent, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.5 }}
            >
              This week&apos;s check-ins
            </Text>
            <View
              className="rounded-2xl p-4"
              style={{ backgroundColor: theme.colours.surface }}
            >
              <View className="flex-row items-center gap-3">
                <View
                  className="h-12 w-12 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${theme.colours.success}20` }}
                >
                  <AppIcon name="happy" size={24} color={theme.colours.success} />
                </View>
                <View className="flex-1">
                  <Text style={{ ...type(16), color: theme.colours.text, fontWeight: "600" }}>
                    {submittedThisWeek > 0
                      ? `Mood was ${moodAverage(checkIns).toLowerCase()}`
                      : "No check-ins this week"}
                  </Text>
                  <Text style={{ ...type(14), color: theme.colours.mutedText }}>
                    {submittedThisWeek} of 7 days checked in
                  </Text>
                </View>
              </View>
            </View>

            {submittedThisWeek > 0 ? (
              <View
                className="rounded-2xl p-4"
                style={{ backgroundColor: theme.colours.surface }}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="h-12 w-12 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${theme.colours.accent}20` }}
                  >
                    <AppIcon name="moon" size={24} color={theme.colours.accent} />
                  </View>
                  <View className="flex-1">
                    <Text style={{ ...type(16), color: theme.colours.text, fontWeight: "600" }}>
                      Sleep was {sleepLabel(checkIns)}
                    </Text>
                    <Text style={{ ...type(13), color: theme.colours.mutedText }}>
                      This is only a pattern, not medical advice.
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            {!submittedThisWeek && !isLoading ? (
              <EmptyState
                icon="heart"
                title="No check-ins this week"
                message="Complete a daily check-in to see your progress here."
                size="large"
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
