import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { PrimaryHeader, type PrimaryIconName } from "@/components/primary/primary-ui";
import {
  clearAllNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/api/notifications";
import { useApiResource } from "@/hooks/use-api-resource";
import type { AppNotification } from "@/types/api";

/**
 * Notification inbox.
 *
 * Replaced a fixed four-item array. Every row is a persisted notification, and
 * the preview shown is the server's `safePreview` -- the same privacy-checked
 * string a push notification carries, so what appears on a lock screen and what
 * appears here can never diverge.
 */

const KIND_ICONS: Record<string, PrimaryIconName> = {
  missed_task: "alert-circle",
  missed_check_in: "alert-circle",
  task_completed: "checkmark-circle",
  task_reminder: "time",
  task_due: "time",
  check_in_reminder: "heart",
  routine_pattern: "trending-up",
  daily_summary: "document-text-outline",
  new_login: "phone-portrait",
  support_message: "chatbubble-ellipses",
  system: "information-circle",
};

const URGENT_KINDS = new Set(["missed_task", "missed_check_in", "routine_pattern"]);

function relativeTime(value: string) {
  const then = new Date(value).getTime();
  const minutes = Math.round((Date.now() - then) / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;

  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Where tapping a notification should take the caregiver. */
function destinationFor(notification: AppNotification) {
  const entity = notification.relatedEntity;
  if (!entity) return null;

  if (entity.type === "check_in") return "/primary/check-in-status";
  if (entity.type === "task_occurrence" || entity.type === "task") {
    return `/primary/task/${entity.id}`;
  }
  if (entity.type === "relationship") return `/primary/person/${entity.id}`;
  return null;
}

function NotificationRow({
  notification,
  onOpen,
}: {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
}) {
  const unread = !notification.readAt;
  const urgent = URGENT_KINDS.has(notification.kind);

  // A failed delivery is shown rather than hidden: a caregiver who believes an
  // alert went out when it did not is worse off than one who can see it failed.
  const failed = notification.deliveryStatus.some((item) => item.status === "failed");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}. ${notification.preview}`}
      onPress={() => onOpen(notification)}
      className={`mb-2 flex-row gap-3 rounded-2xl border p-4 active:opacity-80 ${
        unread ? "border-brand-navy/20 bg-white" : "border-slate-200 bg-white/60"
      }`}
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-full ${
          urgent ? "bg-brand-error/10" : "bg-brand-aqua"
        }`}
      >
        <AppIcon
          name={KIND_ICONS[notification.kind] || "information-circle"}
          size={22}
          color={urgent ? "#B4423A" : "#123F4A"}
        />
      </View>

      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text
            className={`flex-1 text-base ${
              unread ? "font-bold text-brand-text" : "font-semibold text-[#4E5668]"
            }`}
          >
            {notification.title}
          </Text>
          {unread ? <View className="h-2.5 w-2.5 rounded-full bg-brand-navy" /> : null}
        </View>

        <Text className="mt-1 text-sm leading-5 text-[#4E5668]">{notification.preview}</Text>

        <View className="mt-1.5 flex-row items-center gap-2">
          <Text className="text-xs text-[#687572]">{relativeTime(notification.createdAt)}</Text>
          {failed ? (
            <Text className="text-xs font-semibold text-brand-warning">
              · Push delivery failed
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function PrimaryNotificationsScreen() {
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  const loader = useCallback(
    async () => (await listNotifications({ unreadOnly: showUnreadOnly, limit: 50 })).data,
    [showUnreadOnly]
  );

  const { data, isLoading, isRefreshing, error, reload, refresh, setData } =
    useApiResource(loader);

  const handleOpen = async (notification: AppNotification) => {
    // Optimistic: marking read is low risk and the list should not flicker.
    if (!notification.readAt && data) {
      setData({
        ...data,
        unreadCount: Math.max(0, data.unreadCount - 1),
        notifications: data.notifications.map((item) =>
          item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
        ),
      });

      markNotificationRead(notification.id).catch(() => {
        // A failed read-marker is not worth interrupting the caregiver for; the
        // next load will show the true state.
      });
    }

    const destination = destinationFor(notification);
    if (destination) router.push(destination as never);
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead();
      await reload();
    } catch {
      await reload();
    }
  };

  const handleClearAll = () => {
    Alert.alert(
      "Clear all notifications?",
      "Every notification in this inbox will be removed. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear all",
          style: "destructive",
          onPress: async () => {
            try {
              await clearAllNotifications();
              await reload();
            } catch {
              await reload();
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor="#123F4A" />
        }
      >
        <PrimaryHeader
          eyebrow="ALERTS"
          title="Notifications"
          subtitle={
            data
              ? data.unreadCount > 0
                ? `${data.unreadCount} unread`
                : "You are all caught up."
              : undefined
          }
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading your notifications…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? null : (
          <>
            <View className="mb-4 flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowUnreadOnly((current) => !current)}
                className={`min-h-10 justify-center rounded-full px-4 active:opacity-70 ${
                  showUnreadOnly ? "bg-brand-navy" : "border border-slate-300 bg-white"
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    showUnreadOnly ? "text-white" : "text-brand-text"
                  }`}
                >
                  Unread only
                </Text>
              </Pressable>

              <View className="flex-1" />

              {data.unreadCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleMarkAll}
                  className="min-h-10 justify-center px-2 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-brand-navy">Mark all read</Text>
                </Pressable>
              ) : null}

              {data.notifications.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleClearAll}
                  className="min-h-10 justify-center px-2 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-brand-error">Clear all</Text>
                </Pressable>
              ) : null}
            </View>

            {data.notifications.length ? (
              data.notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onOpen={handleOpen}
                />
              ))
            ) : (
              <EmptyState
                icon="notifications-outline"
                title={showUnreadOnly ? "Nothing unread" : "No notifications yet"}
                message={
                  showUnreadOnly
                    ? "You have read everything."
                    : "Alerts about missed tasks and check-ins will appear here."
                }
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
