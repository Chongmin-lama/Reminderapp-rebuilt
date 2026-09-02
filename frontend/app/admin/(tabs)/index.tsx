import { router } from "expo-router";
import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminCard,
  AdminHeader,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import { fetchAdminDashboard } from "@/services/api/admin";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * Admin dashboard.
 *
 * Replaced a hardcoded stats array. Every figure is a live count.
 *
 * Note what is deliberately absent: no check-in answers, no task titles, no
 * notification bodies. An administrator manages the system, not the care inside
 * it, and the API does not return that content to this role at all.
 */

function Metric({
  value,
  label,
  tone = "navy",
}: {
  value: number | string;
  label: string;
  tone?: "navy" | "good" | "warn" | "bad";
}) {
  const colour = {
    navy: adminColors.navy,
    good: "#2E7D5B",
    warn: "#B07A16",
    bad: "#B4423A",
  }[tone];

  return (
    <View className="mb-3 min-w-[45%] flex-1">
      <Text className="text-2xl font-bold" style={{ color: colour }}>
        {value}
      </Text>
      <Text className="mt-0.5 text-xs font-semibold uppercase tracking-[0.8px] text-[#687572]">
        {label}
      </Text>
    </View>
  );
}

export default function AdminDashboardScreen() {
  const loader = useCallback(async () => (await fetchAdminDashboard()).data, []);
  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={adminColors.navy} />
        }
      >
        <AdminHeader
          eyebrow="SYSTEM"
          title="Admin dashboard"
          subtitle="Live counts from the database."
        />

        {isLoading ? (
          <LoadingState message="Loading system statistics…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? null : (
          <>
            <AdminSectionTitle title="Accounts" action="Manage" onAction={() => router.push("/admin/users" as never)} />
            <AdminCard>
              <View className="flex-row flex-wrap">
                <Metric value={data.users.primaryUsers} label="Caregivers" />
                <Metric value={data.users.secondaryUsers} label="Care receivers" />
                <Metric value={data.users.active} label="Active" tone="good" />
                <Metric
                  value={data.users.suspended}
                  label="Suspended"
                  tone={data.users.suspended > 0 ? "bad" : "navy"}
                />
                <Metric value={data.users.newInLast7Days} label="New this week" />
                <Metric value={data.users.signedInLast7Days} label="Signed in (7 d)" />
              </View>
            </AdminCard>

            <AdminSectionTitle title="Care activity" />
            <AdminCard>
              <View className="flex-row flex-wrap">
                <Metric value={data.care.activeConnections} label="Connections" />
                <Metric value={data.care.totalTasks} label="Tasks" />
                <Metric value={data.activity.occurrencesCompleted} label="Completed" tone="good" />
                <Metric
                  value={data.activity.occurrencesMissed}
                  label="Missed"
                  tone={data.activity.occurrencesMissed > 0 ? "warn" : "navy"}
                />
                <Metric value={data.activity.checkInsSubmitted} label="Check-ins done" tone="good" />
                <Metric
                  value={data.activity.checkInsMissed}
                  label="Check-ins missed"
                  tone={data.activity.checkInsMissed > 0 ? "warn" : "navy"}
                />
              </View>

              <View className="mt-2 flex-row gap-2 rounded-xl bg-brand-aqua/40 p-3">
                <AppIcon name="lock-closed" size={16} color={adminColors.navy} />
                <Text className="flex-1 text-xs leading-4 text-[#4E5668]">
                  These are counts only. Check-in answers, personal reflections and task notes are
                  not available to administrators.
                </Text>
              </View>
            </AdminCard>

            <AdminSectionTitle
              title="Delivery and security"
              action="Details"
              onAction={() => router.push("/admin/notification-status" as never)}
            />
            <AdminCard>
              <View className="flex-row flex-wrap">
                <Metric value={data.notifications.total} label="Notifications" />
                <Metric
                  value={data.notifications.withFailedDelivery}
                  label="Failed delivery"
                  tone={data.notifications.withFailedDelivery > 0 ? "bad" : "good"}
                />
                <Metric
                  value={data.security.deniedAuthAttemptsLast24h}
                  label="Denied logins (24 h)"
                  tone={data.security.deniedAuthAttemptsLast24h > 10 ? "bad" : "navy"}
                />
                <Metric value={data.storage.filesStored} label="Files stored" />
              </View>
            </AdminCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
