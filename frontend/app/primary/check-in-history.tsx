import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";

import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import { listCheckIns } from "@/services/api/check-ins";
import { listConnections } from "@/services/api/care-connections";
import { todayLocalDate, localDateDaysBack } from "@/utils/local-date";
import {
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
} from "@/components/primary/primary-ui";
import type { CheckIn } from "@/types/api";

const MOOD_LABEL: Record<string, string> = {
  very_good: "Very good",
  good: "Good",
  okay: "Okay",
  low: "Low",
  very_low: "Very low",
};

const SLEEP_LABEL: Record<string, string> = {
  good: "Good",
  average: "Average",
  poor: "Poor",
};

const ENERGY_LABEL: Record<string, string> = {
  high: "High",
  normal: "Normal",
  low: "Low",
};

const RANGE_DAYS: Record<string, number> = {
  "7 days": 7,
  "30 days": 30,
  "3 months": 90,
};

function formatLocalDate(localDate: string) {
  return new Date(`${localDate}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function CheckInRow({ entry }: { entry: CheckIn }) {
  const answers = entry.answers;
  const isPrivate = !answers || entry.reflection?.withheld === true && !answers.mood;
  const submitted = entry.state === "submitted";

  return (
    <PrimaryCard>
      <View className="flex-row items-center gap-3">
        <PrimaryIcon
          name={
            !submitted
              ? "close-circle-outline"
              : isPrivate
                ? "lock-closed-outline"
                : "happy-outline"
          }
        />
        <View className="flex-1">
          <Text className="text-base font-semibold text-brand-text">
            {formatLocalDate(entry.localDate)}
          </Text>
          {!submitted ? (
            <Text className="mt-1 text-sm text-[#687572]">Missed</Text>
          ) : answers?.mood ? (
            <Text className="mt-1 text-sm text-[#687572]">
              Mood: {MOOD_LABEL[answers.mood] ?? answers.mood}
              {answers.sleep ? ` · Sleep: ${SLEEP_LABEL[answers.sleep] ?? answers.sleep}` : ""}
              {answers.energy ? ` · Energy: ${ENERGY_LABEL[answers.energy] ?? answers.energy}` : ""}
            </Text>
          ) : (
            <Text className="mt-1 text-sm text-[#687572]">
              This check-in was kept private.
            </Text>
          )}
        </View>
      </View>
    </PrimaryCard>
  );
}

export default function PrimaryCheckInHistoryScreen() {
  const { id: secondaryUserId } = useLocalSearchParams<{ id?: string }>();
  const [range, setRange] = useState("7 days");

  const loader = useCallback(async () => {
    let targetId = secondaryUserId;
    if (!targetId) {
      const { data } = await listConnections();
      targetId = data.connections[0]?.secondaryUser?.id;
    }
    if (!targetId) return { checkIns: [] as CheckIn[], secondaryName: "" };

    const days = RANGE_DAYS[range] ?? 7;
    const connections = await listConnections();
    const connection = connections.data.connections.find(
      (c) => c.secondaryUser?.id === targetId,
    );
    const timeZone =
      connection?.secondaryUser?.timezone || "Asia/Kathmandu";

    const { data } = await listCheckIns({
      secondaryUserId: targetId,
      fromLocalDate: localDateDaysBack(timeZone, days),
      toLocalDate: todayLocalDate(timeZone),
      limit: 100,
    });

    return {
      checkIns: data.checkIns,
      secondaryName: connection?.secondaryUser?.fullName?.split(" ")[0] ?? "them",
    };
  }, [secondaryUserId, range]);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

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
          eyebrow="WELL-BEING"
          title="Check-in history"
          subtitle={
            data?.secondaryName
              ? `Review what ${data.secondaryName} chose to share.`
              : "Review shared check-in information."
          }
          showBack
        />

        <View className="flex-row gap-2">
          {Object.keys(RANGE_DAYS).map((item) => (
            <Pressable
              key={item}
              onPress={() => setRange(item)}
              className={`min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 ${range === item ? "bg-brand-navy" : "bg-white"}`}
            >
              <Text className={`text-sm font-semibold ${range === item ? "text-white" : "text-brand-text"}`}>
                {item}
              </Text>
            </Pressable>
          ))}
        </View>

        {isLoading ? (
          <LoadingState message="Loading check-in history…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.checkIns.length ? (
          <EmptyState
            icon="happy-outline"
            title="No check-ins yet"
            message={`No check-ins found in the last ${range}.`}
          />
        ) : (
          data.checkIns.map((entry) => <CheckInRow key={entry.id} entry={entry} />)
        )}

        <PrimaryCard className="bg-brand-aqua">
          <Text className="font-semibold text-brand-text">Respecting their privacy</Text>
          <Text className="mt-2 text-sm leading-5 text-[#4E5668]">
            Only information they choose to share appears here. Private reflections remain hidden.
          </Text>
        </PrimaryCard>
      </ScrollView>
    </SafeAreaView>
  );
}
