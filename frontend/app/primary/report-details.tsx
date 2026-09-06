import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";

import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import { fetchReport } from "@/services/api/reports";
import { listConnections } from "@/services/api/care-connections";
import {
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";
import type { ReportPeriod } from "@/types/api";

const PERIODS: { key: ReportPeriod; label: string }[] = [
  { key: "weekly", label: "This week" },
  { key: "monthly", label: "This month" },
  { key: "daily", label: "Today" },
];

export default function PrimaryReportDetailsScreen() {
  const { id: secondaryUserId } = useLocalSearchParams<{ id?: string }>();
  const [period, setPeriod] = useState<ReportPeriod>("weekly");

  const loader = useCallback(async () => {
    let targetId = secondaryUserId;
    let targetName = "";

    if (!targetId) {
      const { data } = await listConnections();
      const first = data.connections[0];
      targetId = first?.secondaryUser?.id;
      targetName = first?.secondaryUser?.fullName ?? "";
    } else {
      const { data } = await listConnections();
      const conn = data.connections.find((c) => c.secondaryUser?.id === targetId);
      targetName = conn?.secondaryUser?.fullName ?? "";
    }

    if (!targetId) return null;

    const { data } = await fetchReport({ period, secondaryUserId: targetId });
    return { report: data.report, name: targetName };
  }, [secondaryUserId, period]);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const report = data?.report;

  function formatDateRange(from: string, to: string) {
    const f = new Date(`${from}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    const t = new Date(`${to}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return from === to ? f : `${f} – ${t}`;
  }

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
          eyebrow="DETAILED REPORT"
          title="Activity breakdown"
          subtitle={
            report
              ? `${formatDateRange(report.period.fromLocalDate, report.period.toLocalDate)} · ${data?.name ?? ""}`
              : "Task and check-in details"
          }
          showBack
        />

        {/* Period selector */}
        <View className="flex-row gap-2">
          {PERIODS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setPeriod(item.key)}
              className={`min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 ${period === item.key ? "bg-brand-navy" : "bg-white"}`}
            >
              <Text className={`text-sm font-semibold ${period === item.key ? "text-white" : "text-brand-text"}`}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {isLoading ? (
          <LoadingState message="Loading report…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !report ? (
          <EmptyState
            icon="document-text-outline"
            title="No data yet"
            message="Add a care receiver and assign tasks to see report details."
          />
        ) : (
          <>
            {/* Completion rate headline */}
            <PrimaryCard className="bg-brand-aqua p-5">
              <Text className="text-xs font-semibold tracking-[1.5px] text-brand-navy">
                COMPLETION RATE
              </Text>
              <Text className="mt-2 text-4xl font-semibold text-brand-text">
                {report.tasks.completionRate !== null
                  ? `${Math.round(report.tasks.completionRate * 100)}%`
                  : "—"}
              </Text>
              <Text className="mt-1 text-sm text-[#4E5668]">
                {report.tasks.completed} completed · {report.tasks.missed} missed ·{" "}
                {report.tasks.pending} pending
              </Text>
            </PrimaryCard>

            {/* Task stats */}
            <PrimaryCard>
              <Text className="mb-3 text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Tasks
              </Text>
              <View className="flex-row gap-3">
                {[
                  { label: "Total", value: report.tasks.total },
                  { label: "Done", value: report.tasks.completed },
                  { label: "Missed", value: report.tasks.missed },
                  { label: "On time", value: report.tasks.onTime },
                ].map((stat) => (
                  <View key={stat.label} className="flex-1 items-center">
                    <Text className="text-2xl font-bold text-brand-navy">{stat.value}</Text>
                    <Text className="text-center text-[10px] font-semibold uppercase text-[#687572]">
                      {stat.label}
                    </Text>
                  </View>
                ))}
              </View>
            </PrimaryCard>

            {/* Check-ins */}
            <PrimaryCard>
              <Text className="mb-3 text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Check-ins
              </Text>
              <View className="flex-row gap-3">
                {[
                  { label: "Expected", value: report.checkIns.expected },
                  { label: "Submitted", value: report.checkIns.submitted },
                  { label: "Missed", value: report.checkIns.missed },
                  { label: "Streak", value: report.checkIns.currentStreakDays },
                ].map((stat) => (
                  <View key={stat.label} className="flex-1 items-center">
                    <Text className="text-2xl font-bold text-brand-navy">{stat.value}</Text>
                    <Text className="text-center text-[10px] font-semibold uppercase text-[#687572]">
                      {stat.label}
                    </Text>
                  </View>
                ))}
              </View>
            </PrimaryCard>

            {/* Daily breakdown */}
            {report.dailyBreakdown.length > 0 ? (
              <>
                <Text className="text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
                  Daily breakdown
                </Text>
                {report.dailyBreakdown.map((day) => {
                  const rate =
                    day.tasks.completionRate !== null
                      ? Math.round(day.tasks.completionRate * 100)
                      : null;
                  const label = new Date(`${day.localDate}T00:00:00`).toLocaleDateString(
                    undefined,
                    { weekday: "short" },
                  );
                  return (
                    <PrimaryCard key={day.localDate}>
                      <View className="flex-row items-center gap-3">
                        <Text className="w-10 font-semibold text-brand-text">{label}</Text>
                        <View className="h-3 flex-1 overflow-hidden rounded-full bg-black/10">
                          <View
                            className="h-full bg-brand-blue"
                            style={{ width: `${rate ?? 0}%` }}
                          />
                        </View>
                        <Text className="w-16 text-right font-semibold text-brand-text">
                          {day.tasks.completed}/{day.tasks.total}
                        </Text>
                      </View>
                    </PrimaryCard>
                  );
                })}
              </>
            ) : null}

            {/* Activity alerts */}
            {report.activityAlerts.length > 0 ? (
              <>
                <Text className="text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
                  Patterns noticed
                </Text>
                {report.activityAlerts.map((alert, index) => (
                  <PrimaryCard key={index}>
                    <View className="flex-row gap-3">
                      <PrimaryIcon name="alert-circle" color={primaryColors.warning} className="bg-yellow-100" />
                      <View className="flex-1">
                        <Text className="font-semibold text-brand-text">{alert.summary}</Text>
                        <Text className="mt-1 text-xs leading-4 text-[#687572]">
                          {alert.disclaimer}
                        </Text>
                      </View>
                    </View>
                  </PrimaryCard>
                ))}
              </>
            ) : null}

            <Text className="text-center text-xs leading-5 text-[#687572]">
              {report.disclaimer}
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
