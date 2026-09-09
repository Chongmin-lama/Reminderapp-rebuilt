import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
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
import { fetchCaregiverDashboard } from "@/services/api/dashboard";
import { getUnreadCount } from "@/services/api/notifications";
import { useAuth } from "@/services/auth/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";
import type { PersonSummary } from "@/types/api";

/**
 * Caregiver dashboard.
 *
 * This screen previously rendered a hardcoded stats array ("Completed 5,
 * Pending 3, Missed 1") and a fixed "Ram · Checked in · Doing well" banner. The
 * caregiver's main decision-making surface was fiction. Every figure now comes
 * from GET /dashboard/caregiver.
 */

function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value * 100)}%`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatDateHeading() {
  return new Date()
    .toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
}

function StatTile({
  value,
  label,
  tone = "navy",
}: {
  value: string | number;
  label: string;
  tone?: "navy" | "good" | "warn" | "bad";
}) {
  const colour = {
    navy: "text-brand-navy",
    good: "text-brand-success",
    warn: "text-brand-warning",
    bad: "text-brand-error",
  }[tone];

  return (
    <View className="flex-1">
      <Text className={`text-2xl font-bold ${colour}`}>{value}</Text>
      <Text className="mt-0.5 text-xs font-semibold uppercase tracking-[0.8px] text-[#687572]">
        {label}
      </Text>
    </View>
  );
}

/** One care receiver's card. */
function PersonCard({ person }: { person: PersonSummary }) {
  const { tasks, checkIn } = person;
  const firstName = person.secondaryUser.fullName?.split(" ")[0] || "Care receiver";

  const checkInState = checkIn?.withheld
    ? { label: "Not shared", tone: "muted" as const }
    : checkIn?.todayState === "submitted"
      ? { label: "Checked in today", tone: "good" as const }
      : checkIn?.todayState === "missed"
        ? { label: "No check-in today", tone: "bad" as const }
        : { label: "Check-in not due yet", tone: "muted" as const };

  const banner = {
    good: "bg-brand-success",
    bad: "bg-brand-error",
    muted: "bg-[#6B7B80]",
  }[checkInState.tone];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${firstName}'s details`}
      onPress={() => router.push(`/primary/person/${person.secondaryUser.id}` as never)}
      className="active:opacity-80"
    >
      <PrimaryCard className="overflow-hidden p-0">
        <View className={`flex-row items-center rounded-2xl justify-between p-4 ${banner}`}>
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-full bg-white/20">
              <AppIcon name="heart" size={22} color={primaryColors.white} />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-[1.2px] text-white/75">
                {person.relationshipLabel}
              </Text>
              <Text className="mt-0.5 text-lg font-semibold text-white">
                {person.secondaryUser.fullName}
              </Text>
              <Text className="text-sm text-white/85">{checkInState.label}</Text>
            </View>
          </View>
          {person.needsAttention ? (
            <View className="rounded-full bg-white/25 px-3 py-1">
              <Text className="text-xs font-bold text-white">NEEDS ATTENTION</Text>
            </View>
          ) : null}
        </View>

        <View className="p-4">
          {tasks?.withheld ? (
            <Text className="text-sm text-[#687572]">
              {firstName} has not shared task activity with you.
            </Text>
          ) : (
            <>
              <View className="flex-row">
                <StatTile value={tasks?.completed ?? 0} label="Done" tone="good" />
                <StatTile value={tasks?.pending ?? 0} label="Pending" tone="warn" />
                <StatTile
                  value={tasks?.missed ?? 0}
                  label="Missed"
                  tone={(tasks?.missed ?? 0) > 0 ? "bad" : "navy"}
                />
                <StatTile value={formatPercent(tasks?.completionRate)} label="Rate" />
              </View>

              {(tasks?.overdueNow ?? 0) > 0 ? (
                <View className="mt-3 flex-row items-center gap-2 rounded-xl bg-brand-error/10 px-3 py-2">
                  <AppIcon name="alert-circle" size={18} color="#B4423A" />
                  <Text className="flex-1 text-sm font-semibold text-brand-error">
                    {tasks?.overdueNow} task{tasks?.overdueNow === 1 ? " is" : "s are"} overdue right
                    now
                  </Text>
                </View>
              ) : null}
            </>
          )}

          {/* Activity alerts always carry their disclaimer, so the caregiver
              cannot see the signal without the context. */}
          {person.activityAlerts.map((alert) => (
            <View key={alert.id} className="mt-3 rounded-xl bg-brand-warning/15 p-3">
              <View className="flex-row items-center gap-2">
                <AppIcon name="alert-circle" size={16} color="#123F4A" />
                <Text className="text-xs font-bold uppercase tracking-[1px] text-brand-navy">
                  Activity pattern
                </Text>
              </View>
              <Text className="mt-1 text-sm font-semibold text-brand-text">{alert.summary}</Text>
              <Text className="mt-1 text-xs leading-4 text-[#687572]">{alert.disclaimer}</Text>
            </View>
          ))}
        </View>
      </PrimaryCard>
    </Pressable>
  );
}

export default function PrimaryHomeScreen() {
  const { user } = useAuth();

  const loader = useCallback(async () => (await fetchCaregiverDashboard()).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const [unreadCount, setUnreadCount] = useState(0);

  // The bell badge refreshes every time this screen regains focus, so reading
  // or clearing notifications updates the home dot immediately.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getUnreadCount()
        .then((response) => {
          if (!cancelled) setUnreadCount(response.data.unreadCount);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const firstName = user?.profile.fullName?.split(" ")[0] || "there";

  const body = () => {
    if (isLoading) return <LoadingState message="Loading today's activity…" />;
    if (error && !data) return <ErrorState message={error} onRetry={reload} />;
    if (!data) return null;

    if (!data.hasConnections) {
      return (
        <EmptyState
          icon="person-add-outline"
          title="No one connected yet"
          message="Add the person you support to start assigning tasks and seeing their daily check-ins."
          action={
            <PrimaryButton
              label="Add a care receiver"
              icon="add"
              onPress={() => router.push("/primary/add-secondary" as never)}
            />
          }
        />
      );
    }

    const { totals, people } = data;

    return (
      <>
        <PrimaryCard>
          <Text className="text-xs font-bold uppercase tracking-[1.2px] text-[#687572]">
            Today across everyone
          </Text>
          <View className="mt-3 flex-row">
            <StatTile value={totals.completedToday} label="Done" tone="good" />
            <StatTile value={totals.pendingToday} label="Pending" tone="warn" />
            <StatTile
              value={totals.missedToday}
              label="Missed"
              tone={totals.missedToday > 0 ? "bad" : "navy"}
            />
            <StatTile value={formatPercent(totals.completionRate)} label="Rate" />
          </View>

          <View className="mt-4 flex-row items-center gap-2 border-t border-slate-100 pt-3">
            <AppIcon name="checkmark-circle" size={18} color="#2E7D5B" />
            <Text className="flex-1 text-sm text-[#4E5668]">
              {totals.checkedInToday} of {totals.peopleSupported} checked in
              {totals.missedCheckInToday > 0
                ? ` · ${totals.missedCheckInToday} missed`
                : totals.awaitingCheckIn > 0
                  ? ` · ${totals.awaitingCheckIn} still due`
                  : ""}
            </Text>
          </View>
        </PrimaryCard>

        {people.map((person) => (
          <PersonCard key={person.relationshipId} person={person} />
        ))}

        <PrimaryButton
          label="Assign a new task"
          icon="add"
          onPress={() => router.push("/primary/create-task" as never)}
        />
        <View className="h-2" />
        <PrimaryButton
          label="View reports"
          icon="document-text-outline"
          variant="secondary"
          onPress={() => router.push("/primary/reports" as never)}
        />
      </>
    );
  };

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
          eyebrow={formatDateHeading()}
          title={`${greeting()}, ${firstName}`}
          subtitle={
            data?.hasConnections
              ? `${data.totals.peopleSupported} ${
                  data.totals.peopleSupported === 1 ? "person" : "people"
                } in your care`
              : "Set up your care network to get started."
          }
          actionIcon="notifications-outline"
          actionBadge={unreadCount}
          onAction={() => router.push("/primary/notifications" as never)}
        />

        {/* A failed refresh keeps the existing figures visible rather than
            blanking a working dashboard. */}
        {error && data ? (
          <View className="rounded-xl bg-brand-warning/15 px-3 py-2">
            <Text className="text-sm text-brand-text">
              Showing saved data — {error.toLowerCase()}
            </Text>
          </View>
        ) : null}

        {body()}
      </ScrollView>
    </SafeAreaView>
  );
}
