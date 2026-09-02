import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useCallback, useState } from "react";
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
import { ChoiceChip } from "@/components/secondary-ui";
import { listConnections } from "@/services/api/care-connections";
import { buildExportRequest, fetchReport } from "@/services/api/reports";
import { useApiResource } from "@/hooks/use-api-resource";
import type { ReportPeriod, TrendDirection } from "@/types/api";

/**
 * Reports, with PDF and CSV export.
 *
 * Every figure comes from GET /reports; the screen this replaces rendered a
 * hardcoded `days` array. The export buttons download the server-rendered file
 * and hand it to the system share sheet, so the caregiver can email or save it.
 */

const PERIODS: [ReportPeriod, string][] = [
  ["daily", "Today"],
  ["weekly", "7 days"],
  ["monthly", "30 days"],
];

function formatPercent(value: number | null) {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function trendText(trend: TrendDirection | undefined, higherIsBetter: boolean) {
  if (!trend || trend.direction === "not_enough_data") return { label: "Not enough data", tone: "muted" };
  if (trend.direction === "steady") return { label: "About the same", tone: "muted" };

  const improving = higherIsBetter ? trend.direction === "up" : trend.direction === "down";
  return {
    label: trend.direction === "up" ? "Higher than earlier" : "Lower than earlier",
    tone: improving ? "good" : "warn",
  };
}

function StatBlock({ value, label }: { value: string | number; label: string }) {
  return (
    <View className="flex-1">
      <Text className="text-2xl font-bold text-brand-navy">{value}</Text>
      <Text className="mt-0.5 text-xs font-semibold uppercase tracking-[0.8px] text-[#687572]">
        {label}
      </Text>
    </View>
  );
}

export default function PrimaryReportsScreen() {
  const [period, setPeriod] = useState<ReportPeriod>("weekly");
  const [personId, setPersonId] = useState<string | undefined>();
  const [exporting, setExporting] = useState<"pdf" | "csv" | null>(null);
  const [exportError, setExportError] = useState("");

  const peopleLoader = useCallback(async () => (await listConnections()).data, []);
  const people = useApiResource(peopleLoader);

  const activePeople = (people.data?.connections || []).filter((item) => item.status === "active");
  const selectedId = personId || activePeople[0]?.secondaryUser?.id;

  const reportLoader = useCallback(
    async () => (await fetchReport({ period, secondaryUserId: selectedId })).data.report,
    [period, selectedId]
  );

  const report = useApiResource(reportLoader, { enabled: Boolean(selectedId) });

  /**
   * Downloads an export.
   *
   * The endpoint needs the bearer token, so a plain Linking.openURL would
   * arrive unauthenticated and get a 401. The file is fetched with the auth
   * header, written to the cache, then passed to the share sheet.
   */
  const handleExport = async (format: "pdf" | "csv") => {
    if (!selectedId || exporting) return;

    setExporting(format);
    setExportError("");

    try {
      const request = await buildExportRequest({ format, period, secondaryUserId: selectedId });

      const target = `${FileSystem.cacheDirectory}activity-report-${Date.now()}.${format}`;
      const result = await FileSystem.downloadAsync(request.url, target, {
        headers: request.headers,
      });

      if (result.status !== 200) {
        throw new Error(`Server responded ${result.status}`);
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri, {
          mimeType: format === "pdf" ? "application/pdf" : "text/csv",
          dialogTitle: "Share activity report",
        });
      } else {
        setExportError("Saved to the app's files, but sharing is not available on this device.");
      }
    } catch {
      setExportError("The report could not be downloaded. Please try again.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <SafeAreaView className=" bg-brand-background" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={report.isRefreshing}
            onRefresh={report.refresh}
            tintColor="#123F4A"
          />
        }
      >
        <PrimaryHeader
          eyebrow="REPORTS"
          title="Activity summary"
          subtitle="Based on recorded activity in the app."
        />

        {people.isLoading ? (
          <LoadingState message="Loading your care network…" />
        ) : people.error ? (
          <ErrorState message={people.error} onRetry={people.reload} />
        ) : !activePeople.length ? (
          <EmptyState
            icon="person-add-outline"
            title="No one connected yet"
            message="Reports appear once you are supporting someone."
          />
        ) : (
          <>
            {activePeople.length > 1 ? (
              <View className="flex-row flex-wrap gap-2">
                {activePeople.map((connection) => (
                  <ChoiceChip
                    key={connection.id}
                    label={connection.secondaryUser?.fullName || "Care receiver"}
                    selected={selectedId === connection.secondaryUser?.id}
                    onPress={() => setPersonId(connection.secondaryUser?.id)}
                  />
                ))}
              </View>
            ) : null}

            {/* Keep a real row height here. ChoiceChip is flexible by design;
                without a sized parent, iOS can paint its contents while the
                row itself reports no height, allowing the next card to cover
                the period buttons. */}
            <View className="flex-row gap-2" style={{ minHeight: 52 }}>
              {PERIODS.map(([value, label]) => (
                <View key={value} style={{ flex: 1, minWidth: 0 }}>
                  <ChoiceChip
                    label={label}
                    selected={period === value}
                    onPress={() => setPeriod(value)}
                  />
                </View>
              ))}
            </View>

            {report.isLoading ? (
              <LoadingState message="Building the report…" />
            ) : report.error && !report.data ? (
              <ErrorState message={report.error} onRetry={report.reload} />
            ) : !report.data ? null : (
              <>
                <PrimaryCard>
                  <Text className="text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                    Tasks
                  </Text>
                  <View className="mt-3 flex-row">
                    <StatBlock value={report.data.tasks.completed} label="Done" />
                    <StatBlock value={report.data.tasks.missed} label="Missed" />
                    <StatBlock
                      value={formatPercent(report.data.tasks.completionRate)}
                      label="Rate"
                    />
                    <StatBlock
                      value={formatPercent(report.data.tasks.punctualityRate)}
                      label="On time"
                    />
                  </View>
                </PrimaryCard>

                <PrimaryCard>
                  <Text className="text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                    Daily check-ins
                  </Text>
                  <View className="mt-3 flex-row">
                    <StatBlock value={report.data.checkIns.submitted} label="Done" />
                    <StatBlock value={report.data.checkIns.missed} label="Missed" />
                    <StatBlock
                      value={formatPercent(report.data.checkIns.submissionRate)}
                      label="Rate"
                    />
                    <StatBlock
                      value={report.data.checkIns.currentStreakDays}
                      label="Streak"
                    />
                  </View>
                </PrimaryCard>

                {report.data.checkIns.trends ? (
                  <PrimaryCard>
                    <Text className="text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                      Wellbeing trends
                    </Text>
                    <Text className="mt-1 text-xs leading-4 text-[#687572]">
                      Averages of their own self-reported answers over this period.
                    </Text>

                    {(
                      [
                        ["Mood", report.data.checkIns.averages.mood, report.data.checkIns.trends.mood, true],
                        ["Sleep", report.data.checkIns.averages.sleep, report.data.checkIns.trends.sleep, true],
                        ["Energy", report.data.checkIns.averages.energy, report.data.checkIns.trends.energy, true],
                        [
                          "Stress level",
                          report.data.checkIns.averages.stressLevel,
                          report.data.checkIns.trends.stressLevel,
                          false,
                        ],
                      ] as [string, number | null, TrendDirection, boolean][]
                    ).map(([label, average, trend, higherIsBetter]) => {
                      const description = trendText(trend, higherIsBetter);
                      const colour =
                        description.tone === "good"
                          ? "text-brand-success"
                          : description.tone === "warn"
                            ? "text-brand-warning"
                            : "text-[#687572]";

                      return (
                        <View
                          key={label}
                          className="flex-row items-center border-b border-slate-100 py-3"
                        >
                          <Text className="flex-1 text-base text-[#4E5668]">{label}</Text>
                          <Text className="mr-3 text-base font-semibold text-brand-text">
                            {average ?? "—"}
                          </Text>
                          <Text className={`text-sm font-semibold ${colour}`}>
                            {description.label}
                          </Text>
                        </View>
                      );
                    })}
                  </PrimaryCard>
                ) : null}

                {/* The disclaimer travels with the figures, on screen as well as
                    in the exported file. */}
                <View className="flex-row gap-2 rounded-2xl bg-brand-aqua/60 p-4">
                  <AppIcon name="information-circle" size={18} color={primaryColors.navy} />
                  <Text className="flex-1 text-xs leading-5 text-[#4E5668]">
                    {report.data.disclaimer}
                  </Text>
                </View>

                {exportError ? (
                  <View className="rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
                    <Text className="text-sm font-semibold text-brand-error">{exportError}</Text>
                  </View>
                ) : null}

                <PrimaryButton
                  label={exporting === "pdf" ? "Preparing PDF…" : "Export as PDF"}
                  icon="download-outline"
                  onPress={() => handleExport("pdf")}
                  disabled={Boolean(exporting)}
                  busy={exporting === "pdf"}
                />
                <PrimaryButton
                  label={exporting === "csv" ? "Preparing CSV…" : "Export as CSV"}
                  icon="download-outline"
                  variant="secondary"
                  onPress={() => handleExport("csv")}
                  disabled={Boolean(exporting)}
                  busy={exporting === "csv"}
                />
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
