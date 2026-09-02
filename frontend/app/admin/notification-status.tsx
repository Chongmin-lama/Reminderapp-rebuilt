import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  AdminCard,
  AdminHeader,
  AdminPill,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import { requestJson } from "@/services/api/client";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * Notification delivery health.
 *
 * Shows delivery status and failure codes, never the notification body. A
 * `safePreview` can name a person, and an administrator has no reason to read
 * one — the API does not return it to this role.
 */

type NotificationHealth = {
  byChannel: Record<string, Record<string, number>>;
  byKind: Record<string, number>;
  recentFailures: {
    id: string;
    kind: string;
    createdAt: string;
    recipientUserId: string;
    failures: { channel: string; failureCode?: string; attemptCount: number }[];
  }[];
};

const FAILURE_EXPLANATIONS: Record<string, string> = {
  no_push_token: "The recipient has no registered device.",
  transport_not_configured: "That channel is not set up in this environment.",
  max_attempts_exceeded: "Retried the maximum number of times and gave up.",
  expo_rejected: "The push provider rejected the message.",
};

export default function AdminNotificationStatusScreen() {
  const loader = useCallback(
    async () =>
      (
        await requestJson<{ data: NotificationHealth }>("/api/v1/admin/notifications/health", {
          method: "GET",
        })
      ).data,
    []
  );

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
          eyebrow="NOTIFICATIONS"
          title="Delivery status"
          subtitle="Real delivery attempts and their outcomes."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading delivery status…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? null : (
          <>
            <AdminSectionTitle title="By channel" />
            {Object.entries(data.byChannel).map(([channel, statuses]) => (
              <AdminCard key={channel}>
                <Text className="text-sm font-bold uppercase tracking-[1px] text-brand-navy">
                  {channel.replace("_", "-")}
                </Text>
                <View className="mt-2 flex-row flex-wrap gap-2">
                  {Object.entries(statuses).map(([status, count]) => (
                    <AdminPill
                      key={status}
                      label={`${status}: ${count}`}
                      tone={
                        status === "failed"
                          ? "error"
                          : status === "delivered" || status === "sent"
                            ? "success"
                            : "warning"
                      }
                    />
                  ))}
                </View>
              </AdminCard>
            ))}

            <AdminSectionTitle title="Recent failures" />
            {!data.recentFailures.length ? (
              <EmptyState
                icon="checkmark-circle"
                title="No delivery failures"
                message="Every notification has been delivered or is still queued."
              />
            ) : (
              data.recentFailures.map((notification) => (
                <AdminCard key={notification.id}>
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-brand-text">
                        {notification.kind.replace(/_/g, " ")}
                      </Text>
                      <Text className="mt-0.5 text-xs text-[#687572]">
                        {new Date(notification.createdAt).toLocaleString()}
                      </Text>

                      {notification.failures.map((failure, index) => (
                        <View key={index} className="mt-2">
                          <Text className="text-xs font-semibold text-brand-error">
                            {failure.channel} · {failure.failureCode || "unknown"} (
                            {failure.attemptCount} attempt
                            {failure.attemptCount === 1 ? "" : "s"})
                          </Text>
                          {failure.failureCode &&
                          FAILURE_EXPLANATIONS[failure.failureCode] ? (
                            <Text className="text-xs text-[#687572]">
                              {FAILURE_EXPLANATIONS[failure.failureCode]}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </View>

                    <AdminPill label="Failed" tone="error" />
                  </View>
                </AdminCard>
              ))
            )}

            <View className="mt-4 rounded-xl bg-brand-aqua/40 p-4">
              <Text className="text-xs leading-4 text-[#4E5668]">
                Message contents are not shown here. Administrators can see that a notification was
                attempted and whether it succeeded, not what it said.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
