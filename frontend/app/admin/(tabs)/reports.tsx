import { router } from "expo-router";
import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminCard,
  AdminHeader,
  AdminListRow,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import { fetchAdminDashboard } from "@/services/api/admin";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * System reporting.
 *
 * This screen previously showed per-person care reports built from a fixture.
 * Care reports are deliberately NOT an admin capability: they contain mood,
 * sleep and stress trends belonging to a specific person, and an administrator
 * has no legitimate reason to read them. Caregivers generate those from their
 * own Reports tab, scoped to people who have shared with them.
 *
 * What an administrator legitimately needs is system health, which is what this
 * screen now shows.
 */
export default function AdminReportsScreen() {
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
          eyebrow="REPORTING"
          title="System health"
          subtitle="Platform-level totals and delivery health."
        />

        {isLoading ? (
          <LoadingState message="Loading system health…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? null : (
          <>
            <AdminCard>
              <Text className="text-sm font-bold uppercase tracking-[1px] text-[#687572]">
                Platform totals
              </Text>
              <View className="mt-3 gap-2">
                {[
                  ["Accounts", data.users.total],
                  ["Active care connections", data.care.activeConnections],
                  ["Tasks created", data.care.totalTasks],
                  ["Task occurrences completed", data.activity.occurrencesCompleted],
                  ["Check-ins submitted", data.activity.checkInsSubmitted],
                  ["Files stored", data.storage.filesStored],
                ].map(([label, value]) => (
                  <View key={String(label)} className="flex-row justify-between py-1">
                    <Text className="text-sm text-[#4E5668]">{label}</Text>
                    <Text className="text-sm font-semibold text-brand-text">{value}</Text>
                  </View>
                ))}
              </View>
            </AdminCard>

            <AdminSectionTitle title="Where to look next" />

            <AdminListRow
              icon="notifications-outline"
              tone={data.notifications.withFailedDelivery > 0 ? "error" : "success"}
              title="Notification delivery"
              subtitle={`${data.notifications.withFailedDelivery} notification(s) with a failed delivery`}
              onPress={() => router.push("/admin/notification-status" as never)}
            />

            <AdminListRow
              icon="shield-checkmark-outline"
              tone={data.security.deniedAuthAttemptsLast24h > 10 ? "warning" : "info"}
              title="Sign-in security"
              subtitle={`${data.security.deniedAuthAttemptsLast24h} denied attempt(s) in 24 hours`}
              onPress={() => router.push("/admin/activity" as never)}
            />

            <AdminListRow
              icon="people-outline"
              tone="info"
              title="Accounts"
              subtitle={`${data.users.active} active, ${data.users.suspended} suspended`}
              onPress={() => router.push("/admin/users" as never)}
            />

            <View className="mt-4 flex-row gap-2 rounded-xl bg-brand-aqua/40 p-4">
              <AppIcon name="lock-closed" size={16} color={adminColors.navy} />
              <Text className="flex-1 text-xs leading-4 text-[#4E5668]">
                Care reports containing a person&apos;s mood, sleep or stress information are
                available to their caregivers only, never to administrators.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
