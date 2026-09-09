import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { ChoiceChip, SecondaryPageHeader } from "@/components/secondary-ui";
import { listOccurrences } from "@/services/api/tasks";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import { useApiResource } from "@/hooks/use-api-resource";
import type { TaskOccurrence } from "@/types/api";

/**
 * The Secondary user's task list.
 *
 * Previously filtered a hardcoded `secondaryTasks` array. It now loads today's
 * real occurrences.
 *
 * Deliberately larger and plainer than the caregiver's equivalent: the report's
 * usability finding is that a single interface density cannot serve both an
 * elderly care receiver and a caregiver reviewing analytics.
 */

type Filter = "now" | "later" | "done" | "missed";

const FILTERS: [Filter, string][] = [
  ["now", "To do now"],
  ["later", "Later today"],
  ["done", "Finished"],
  ["missed", "Missed"],
];

const CATEGORY_ICONS: Record<string, Parameters<typeof AppIcon>[0]["name"]> = {
  medication: "medical",
  meal: "restaurant",
  exercise: "walk",
  appointment: "calendar",
  household: "home",
  personal_care: "heart",
  general: "checkmark-circle",
};

function localTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function bucketOf(occurrence: TaskOccurrence, now: number): Filter {
  if (occurrence.state === "completed" || occurrence.state === "unable")
    return "done";
  if (occurrence.state === "missed") return "missed";

  const dueAt = new Date(occurrence.dueAt).getTime();
  const snoozedUntil = occurrence.snoozedUntil
    ? new Date(occurrence.snoozedUntil).getTime()
    : null;
  const startAt =
    snoozedUntil || new Date(occurrence.scheduledStartAt).getTime();

  // "Now" means it has started, or it is due within the hour: an elderly user
  // should not have to work out what needs doing from a list of clock times.
  if (startAt <= now || (!snoozedUntil && dueAt - now <= 60 * 60 * 1000))
    return "now";
  return "later";
}

function BigTaskCard({ occurrence }: { occurrence: TaskOccurrence }) {
  const done = occurrence.state === "completed";
  const unable = occurrence.state === "unable";
  const missed = occurrence.state === "missed";

  const tone = done
    ? "border-brand-success bg-brand-success/10"
    : missed
      ? "border-[#A7ACB8] bg-[#A7ACB8]/10"
      : "border-slate-200 bg-white";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${occurrence.title}, due ${localTime(occurrence.dueAt)}`}
      onPress={() => router.push(`/secondary/task/${occurrence.id}` as never)}
      className={`mb-3 rounded-2xl border-2 p-5 active:opacity-80 ${tone}`}
    >
      <View className="flex-row items-center gap-4">
        <View
          className={`h-16 w-16 items-center justify-center rounded-2xl ${
            done
              ? "bg-brand-success"
              : missed
                ? "bg-[#A7ACB8]"
                : "bg-brand-aqua"
          }`}
        >
          <AppIcon
            name={
              done
                ? "checkmark-circle"
                : CATEGORY_ICONS[occurrence.category || "general"]
            }
            size={32}
            color={done || missed ? "#FFFFFF" : "#123F4A"}
          />
        </View>

        <View className="flex-1">
          <Text className="text-lg font-semibold text-[#4E5668]">
            {localTime(occurrence.snoozedUntil || occurrence.scheduledStartAt)}
          </Text>
          <Text className="mt-0.5 text-xl font-bold leading-7 text-brand-text">
            {occurrence.title}
          </Text>

          {done ? (
            <Text className="mt-1 text-base text-brand-success">
              Finished
              {occurrence.completion?.timing === "late"
                ? " (a little late)"
                : ""}
            </Text>
          ) : unable ? (
            <Text className="mt-1 text-base text-[#687572]">
              Marked as could not do
            </Text>
          ) : missed ? (
            <Text className="mt-1 text-base text-[#687572]">
              Not marked done
            </Text>
          ) : occurrence.snoozedUntil ? (
            <Text className="mt-1 text-base text-brand-blue">
              Reminder moved to {localTime(occurrence.snoozedUntil)}
            </Text>
          ) : (
            <Text className="mt-1 text-base text-[#4E5668]">
              Due by {localTime(occurrence.dueAt)}
            </Text>
          )}
        </View>

        {!done && !missed && !unable ? (
          <AppIcon name="chevron-forward" size={28} color="#123F4A" />
        ) : null}
      </View>
    </Pressable>
  );
}

export default function SecondaryTasksScreen() {
  const [filter, setFilter] = useState<Filter>("now");
  const { snoozed } = useLocalSearchParams<{ snoozed?: string }>();
  const [now, setNow] = useState(() => Date.now());
  const { user } = useAuth();

  const loader = useCallback(async () => {
    const today = todayLocalDate(user?.profile?.timezone || "Asia/Kathmandu");
    const result = (await listOccurrences({ localDate: today })).data;
    setNow(Date.now());
    return result;
  }, [user?.profile?.timezone]);

  const { data, isLoading, isRefreshing, error, reload, refresh } =
    useApiResource(loader);

  const grouped = useMemo(() => {
    const buckets: Record<Filter, TaskOccurrence[]> = {
      now: [],
      later: [],
      done: [],
      missed: [],
    };

    for (const occurrence of data?.occurrences || []) {
      if (occurrence.state === "cancelled") continue;
      buckets[bucketOf(occurrence, now)].push(occurrence);
    }

    return buckets;
  }, [data, now]);

  const visible = grouped[filter];

  const emptyMessage: Record<Filter, { title: string; message: string }> = {
    now: {
      title: "Nothing to do right now",
      message: "You are all caught up. Well done.",
    },
    later: {
      title: "Nothing later today",
      message: "There is nothing else scheduled for today.",
    },
    done: {
      title: "Nothing finished yet",
      message: "Tasks you complete will appear here.",
    },
    missed: {
      title: "Nothing missed",
      message: "You have not missed anything today.",
    },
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
          eyebrow="TODAY'S PLAN"
          title="My tasks"
          subtitle="Tap a task to see what to do, or to mark it done."
        />

        {snoozed === "30" ? (
          <View className="mb-4 flex-row items-center gap-3 rounded-2xl border border-brand-blue/30 bg-brand-aqua p-4">
            <AppIcon name="time-outline" size={24} color="#123F4A" />
            <Text className="flex-1 text-base font-bold text-brand-text">
              Reminder moved 30 minutes later.
            </Text>
          </View>
        ) : null}

        {isLoading ? (
          <LoadingState message="Loading your tasks…" size="large" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : (
          <>
            <View className="mb-4 flex-row flex-wrap gap-2">
              {FILTERS.map(([value, label]) => (
                <View key={value} className="min-w-[47%]">
                  <ChoiceChip
                    label={`${label} (${grouped[value].length})`}
                    selected={filter === value}
                    onPress={() => setFilter(value)}
                  />
                </View>
              ))}
            </View>

            {visible.length ? (
              visible.map((occurrence) => (
                <BigTaskCard key={occurrence.id} occurrence={occurrence} />
              ))
            ) : (
              <EmptyState
                title={emptyMessage[filter].title}
                message={emptyMessage[filter].message}
                size="large"
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
