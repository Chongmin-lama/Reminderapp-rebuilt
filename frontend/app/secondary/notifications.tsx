import { router } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { useApiResource } from "@/hooks/use-api-resource";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import {
  clearAllNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/api/notifications";
import type { AppNotification } from "@/types/api";

function relativeDay(value: string) {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });
}

function timeOfDay(value: string) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

const KIND_ICON: Record<string, { name: string; bg: string; color: string }> = {
  missed_task:       { name: "alert-circle",          bg: "#FEE2E2", color: "#B4423A" },
  task_reminder:     { name: "time-outline",           bg: "#DBEAFE", color: "#293681" },
  task_due:          { name: "time-outline",           bg: "#DBEAFE", color: "#293681" },
  check_in_reminder: { name: "happy-outline",          bg: "#D0E7E6", color: "#123F4A" },
  support_message:   { name: "heart",                  bg: "#FCE7F3", color: "#9D2B7A" },
  system:            { name: "information-circle",     bg: "#F1F5F9", color: "#293681" },
};

export default function SecondaryNotificationsScreen() {
  const { theme } = useAccessibility();
  const type = useScaledType();
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  const loader = useCallback(
    async () =>
      (await listNotifications({ unreadOnly: showUnreadOnly, limit: 50 })).data,
    [showUnreadOnly],
  );
  const { data, isLoading, isRefreshing, error, reload, refresh, setData } =
    useApiResource(loader);

  const dismiss = (notification: AppNotification) => {
    // Optimistically remove from list and mark read on server.
    if (data) {
      setData({
        ...data,
        unreadCount: notification.readAt ? data.unreadCount : Math.max(0, data.unreadCount - 1),
        notifications: data.notifications.filter((n) => n.id !== notification.id),
      });
    }
    markNotificationRead(notification.id).catch(() => {});
  };

  const clearAll = async () => {
    await markAllNotificationsRead();
    await reload();
  };

  const deleteAll = () => {
    Alert.alert(
      "Clear all notifications?",
      "Every message here will be removed. This cannot be undone.",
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

  const handleOpen = (notification: AppNotification) => {
    if (!notification.readAt && data) {
      setData({
        ...data,
        unreadCount: Math.max(0, data.unreadCount - 1),
        notifications: data.notifications.map((item) =>
          item.id === notification.id
            ? { ...item, readAt: new Date().toISOString() }
            : item,
        ),
      });
      markNotificationRead(notification.id).catch(() => {});
    }

    const entity = notification.relatedEntity;
    if (entity?.type === "task_occurrence") {
      router.push(`/secondary/task/${entity.id}` as never);
    } else if (entity?.type === "check_in") {
      router.push("/secondary/(tabs)/check-in" as never);
    }
  };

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
          eyebrow="MESSAGES"
          title="My messages"
          subtitle="Reminders and messages from the people who support you."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading your messages…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : !data?.notifications.length ? (
          <EmptyState
            icon="notifications-outline"
            title="No messages yet"
            message="Reminders will appear here when they arrive."
            size="large"
          />
        ) : (
          <>
            {/* Same action row as the caregiver's inbox: unread filter on the
                left, "Mark all read" and "Clear all" on the right. */}
            <View className="mb-4 flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowUnreadOnly((current) => !current)}
                className={`min-h-10 justify-center rounded-full px-4 active:opacity-70 ${
                  showUnreadOnly ? "bg-brand-navy" : "border border-slate-300 bg-white"
                }`}
                style={{ minHeight: theme.minTouchTarget }}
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
                  onPress={clearAll}
                  className="min-h-10 justify-center px-2 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-brand-navy">Mark all read</Text>
                </Pressable>
              ) : null}

              {data.notifications.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={deleteAll}
                  className="min-h-10 justify-center px-2 active:opacity-70"
                >
                  <Text className="text-sm font-semibold text-brand-error">Clear all</Text>
                </Pressable>
              ) : null}
            </View>

            {data.notifications.map((notification) => {
              const unread = !notification.readAt;
              const isMissed = notification.kind === "missed_task";
              const iconInfo = KIND_ICON[notification.kind] ?? KIND_ICON.system;

              return (
                <Pressable
                  key={notification.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${notification.title}. ${notification.preview}`}
                  onPress={() => handleOpen(notification)}
                  className="active:opacity-80"
                >
                  <View
                    className="rounded-2xl p-4"
                    style={{
                      backgroundColor: theme.colours.surface,
                      borderWidth: 2,
                      borderColor: unread
                        ? isMissed
                          ? "#FECACA"
                          : theme.colours.accent + "40"
                        : theme.colours.border,
                    }}
                  >
                    <View className="flex-row items-start gap-3">
                      {/* Icon */}
                      <View
                        className="h-12 w-12 items-center justify-center rounded-2xl"
                        style={{ backgroundColor: iconInfo.bg }}
                      >
                        <AppIcon
                          name={iconInfo.name as never}
                          size={Math.round(24 * theme.scale)}
                          color={iconInfo.color}
                        />
                      </View>

                      {/* Content */}
                      <View className="flex-1">
                        <Text
                          style={{
                            ...type(11),
                            color: theme.colours.mutedText,
                            fontWeight: "600",
                            textTransform: "uppercase",
                            letterSpacing: 1,
                          }}
                        >
                          {relativeDay(notification.createdAt)} · {timeOfDay(notification.createdAt)}
                        </Text>
                        <Text
                          className="mt-1"
                          style={{
                            ...type(17),
                            color: theme.colours.text,
                            fontWeight: unread ? "700" : "600",
                          }}
                        >
                          {notification.title}
                        </Text>
                        <Text
                          className="mt-1"
                          style={{ ...type(15), color: theme.colours.mutedText, lineHeight: 22 }}
                        >
                          {notification.preview}
                        </Text>
                      </View>

                      {/* Unread dot */}
                      {unread ? (
                        <View
                          className="mt-1 h-3 w-3 rounded-full"
                          style={{ backgroundColor: isMissed ? "#B4423A" : theme.colours.accent }}
                        />
                      ) : null}
                    </View>

                    {/* Dismiss/clear button for missed task notifications */}
                    {isMissed ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear this notification"
                        onPress={(e) => {
                          e.stopPropagation?.();
                          dismiss(notification);
                        }}
                        className="mt-3 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 active:opacity-70"
                style={{ minHeight: theme.minTouchTarget }}
                      >
                        <AppIcon name="close-circle-outline" size={18} color={theme.colours.mutedText} />
                        <Text style={{ ...type(14), color: theme.colours.mutedText, fontWeight: "600" }}>
                          Clear
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

