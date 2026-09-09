import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { listCheckIns } from "@/services/api/check-ins";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/services/auth/auth-context";
import { isTodayLocalDate } from "@/utils/local-date";

/**
 * The care receiver's own history.
 *
 * Shows their check-in record for the last two weeks in encouraging, plain
 * language. Deliberately free of rates and percentages: this screen is for the
 * person, not for assessment, and the report's usability finding is that
 * analytics belong on the caregiver side.
 */

const MOOD_LABELS: Record<string, string> = {
  very_good: "Very good",
  good: "Good",
  okay: "Okay",
  low: "Low",
  very_low: "Very low",
};

function dayLabel(localDate: string, timeZone: string) {
  const date = new Date(`${localDate}T00:00:00`);
  if (isTodayLocalDate(localDate, timeZone)) return "Today";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

export default function SecondaryHistoryScreen() {
  const { theme } = useAccessibility();
  const type = useScaledType();
  const { user } = useAuth();

  const loader = useCallback(async () => (await listCheckIns({ limit: 14 })).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const submitted = (data?.checkIns || []).filter((item) => item.state === "submitted");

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
          eyebrow="MY HISTORY"
          title="How I have been"
          subtitle="Your check-ins from the last two weeks."
        />

        {isLoading ? (
          <LoadingState message="Loading your history…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : !submitted.length ? (
          <EmptyState
            icon="heart"
            title="No check-ins yet"
            message="When you do your daily check-in, it will appear here."
            size="large"
          />
        ) : (
          <>
            <View
              className="mb-5 flex-row items-center gap-4 rounded-2xl p-5"
              style={{ backgroundColor: `${theme.colours.accent}14` }}
            >
              <AppIcon
                name="checkmark-circle"
                size={Math.round(32 * theme.scale)}
                color={theme.colours.success}
              />
              <Text className="flex-1 font-semibold" style={{ ...type(17), color: theme.colours.text }}>
                You checked in on {submitted.length} of the last{" "}
                {data?.checkIns.length ?? 0} days.
              </Text>
            </View>

            {(data?.checkIns || []).map((checkIn) => {
              const done = checkIn.state === "submitted";

              return (
                <View
                  key={checkIn.id}
                  className="mb-3 rounded-2xl p-5"
                  style={{
                    backgroundColor: theme.colours.surface,
                    borderColor: done ? theme.colours.success : theme.colours.border,
                    borderWidth: 2,
                  }}
                >
                  <View className="flex-row items-center gap-3">
                    <AppIcon
                      name={done ? "checkmark-circle" : "close-circle"}
                      size={Math.round(26 * theme.scale)}
                      color={done ? theme.colours.success : theme.colours.mutedText}
                    />
                    <View className="flex-1">
                      <Text
                        className="font-bold"
                        style={{ ...type(18), color: theme.colours.text }}
                      >
                        {dayLabel(checkIn.localDate, user?.profile?.timezone || "Asia/Kathmandu")}
                      </Text>
                      <Text style={{ ...type(15), color: theme.colours.mutedText }}>
                        {done
                          ? `You felt ${MOOD_LABELS[checkIn.answers?.mood || ""]?.toLowerCase() || "okay"}`
                          : checkIn.state === "missed"
                            ? "No check-in this day"
                            : "Not due yet"}
                      </Text>
                    </View>
                  </View>

                  {done && checkIn.reflection?.text ? (
                    <Text
                      className="mt-3 italic"
                      style={{ ...type(15), color: theme.colours.text }}
                    >
                      “{checkIn.reflection.text}”
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
