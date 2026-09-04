import { router } from "expo-router";
import { useCallback } from "react";
import {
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
import {
  listNotifications,
  markNotificationRead,
} from "@/services/api/notifications";
import { useApiResource } from "@/hooks/use-api-resource";
import type { AppNotification } from "@/types/api";

/**
 * The Secondary user's message list.
 *
 * Deliberately much plainer than the caregiver's inbox: no filters, no
 * delivery-status detail, no "mark all read" bar. The report's usability
 * requirement is few actions per screen and an obvious primary action, so a row
 * here does one thing — open the thing it is about.
 */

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

export default function SecondaryNotificationsScreen() {
  const loader = useCallback(
    async () => (await listNotifications({ limit: 30 })).data,
    [],
  );
  const { data, isLoading, isRefreshing, error, reload, refresh, setData } =
    useApiResource(loader);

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
      router.push("/secondary/check-in" as never);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor="#123F4A"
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
          data.notifications.map((notification) => {
            const unread = !notification.readAt;

            return (
              <Pressable
                key={notification.id}
                accessibilityRole="button"
                accessibilityLabel={`${notification.title}. ${notification.preview}`}
                onPress={() => handleOpen(notification)}
                className={`mb-3 rounded-2xl border-2 p-5 active:opacity-80 ${
                  unread
                    ? "border-brand-navy bg-white"
                    : "border-slate-200 bg-white/70"
                }`}
              >
                <View className="flex-row items-center gap-4">
                  <View className="h-14 w-14 items-center justify-center rounded-2xl bg-brand-aqua">
                    <AppIcon
                      name="notifications-outline"
                      size={28}
                      color="#123F4A"
                    />
                  </View>

                  <View className="flex-1">
                    <Text className="text-base font-semibold text-[#4E5668]">
                      {relativeDay(notification.createdAt)} ·{" "}
                      {timeOfDay(notification.createdAt)}
                    </Text>
                    <Text className="mt-1 text-xl font-bold leading-7 text-brand-text">
                      {notification.title}
                    </Text>
                    <Text className="mt-1 text-lg leading-7 text-[#4E5668]">
                      {notification.preview}
                    </Text>
                  </View>

                  {unread ? (
                    <View className="h-3.5 w-3.5 rounded-full bg-brand-navy" />
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
