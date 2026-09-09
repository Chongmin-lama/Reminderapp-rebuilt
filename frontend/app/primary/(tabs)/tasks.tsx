import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CompletionPhoto } from "@/components/completion-photo";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import { PrimaryButton, PrimaryCard, PrimaryHeader } from "@/components/primary/primary-ui";
import { ChoiceChip } from "@/components/secondary-ui";
import { listConnections } from "@/services/api/care-connections";
import { listOccurrences } from "@/services/api/tasks";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import { useApiResource } from "@/hooks/use-api-resource";
import type { TaskOccurrence } from "@/types/api";

/**
 * The caregiver's monitoring view of today's tasks.
 *
 * Replaced the hardcoded `careTasks` array. Shows every occurrence across all
 * the people this caregiver supports, with the completion evidence the
 * Investigation Report's first research gap is about: not just "was a reminder
 * sent" but what actually happened, when, and whether it was on time.
 */

type Filter = "all" | "scheduled" | "completed" | "missed";

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["scheduled", "Pending"],
  ["completed", "Done"],
  ["missed", "Missed"],
];

const STATE_STYLE: Record<string, { label: string; tone: string; text: string }> = {
  scheduled: { label: "Pending", tone: "bg-brand-warning/20", text: "text-[#8A6512]" },
  completed: { label: "Done", tone: "bg-brand-success/15", text: "text-brand-success" },
  unable: { label: "Could not do", tone: "bg-slate-100", text: "text-[#687572]" },
  missed: { label: "Missed", tone: "bg-brand-error/15", text: "text-brand-error" },
  cancelled: { label: "Cancelled", tone: "bg-slate-100", text: "text-[#8A9199]" },
};

function localTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function PersonChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className={`rounded-full px-4 active:opacity-75 ${
        selected ? "border border-brand-navy bg-brand-navy" : "border border-slate-300 bg-white"
      }`}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text
        className={`text-sm font-semibold ${selected ? "text-white" : "text-brand-text"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function OccurrenceRow({ occurrence }: { occurrence: TaskOccurrence }) {
  const style = STATE_STYLE[occurrence.state] || STATE_STYLE.scheduled;
  const completion = occurrence.completion;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/primary/task/${occurrence.taskId}` as never)}
      className="active:opacity-80"
    >
      <PrimaryCard>
        <View className="flex-row items-start gap-3">
          <View className="flex-1">
            <Text className="text-xs font-semibold text-brand-blue">
              {localTime(occurrence.scheduledStartAt)} · {occurrence.category}
            </Text>
            <Text className="mt-1 text-base font-semibold text-brand-text">
              {occurrence.title}
            </Text>

            {completion ? (
              <Text className="mt-1 text-sm text-[#4E5668]">
                {completion.outcome === "completed" ? "Completed" : "Marked unable"} at{" "}
                {localTime(completion.completedAt)}
                {completion.timing === "late" ? " · late" : " · on time"}
              </Text>
            ) : occurrence.state === "missed" ? (
              <Text className="mt-1 text-sm text-brand-error">
                Not marked done by {localTime(occurrence.dueAt)}
              </Text>
            ) : (
              <Text className="mt-1 text-sm text-[#687572]">
                Due by {localTime(occurrence.dueAt)}
              </Text>
            )}

            {/* Completion evidence. A withheld note is acknowledged rather than
                omitted, so its absence is never mistaken for "no note". */}
            {completion?.note ? (
              <Text className="mt-2 text-sm italic leading-5 text-[#4E5668]">
                “{completion.note}”
              </Text>
            ) : completion?.noteWithheld ? (
              <Text className="mt-2 text-sm italic text-[#8A9199]">
                A note was added but is not shared with you.
              </Text>
            ) : null}

            {completion?.imageAssetId ? (
              <View className="mt-2">
                <CompletionPhoto assetId={completion.imageAssetId} />
              </View>
            ) : completion?.imageWithheld ? (
              <Text className="mt-1 text-xs italic text-[#8A9199]">
                A photo was added but is not shared with you.
              </Text>
            ) : null}
          </View>

          <View className={`rounded-full px-3 py-1.5 ${style.tone}`}>
            <Text className={`text-xs font-semibold ${style.text}`}>{style.label}</Text>
          </View>
        </View>
      </PrimaryCard>
    </Pressable>
  );
}

export default function PrimaryTasksScreen() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  // Empty string = everyone; otherwise a person's secondary user id.
  const [personId, setPersonId] = useState("");

  const peopleLoader = useCallback(async () => {
    const response = await listConnections();
    return (response.data.connections || []).filter(
      (connection) => connection.status === "active" && connection.secondaryUser,
    );
  }, []);
  const { data: connections } = useApiResource(peopleLoader);

  const loader = useCallback(async () => {
    const person = (connections || []).find(
      (connection) => connection.secondaryUser?.id === personId,
    );
    const timeZone =
      person?.secondaryUser?.timezone ||
      user?.profile?.timezone ||
      "Asia/Kathmandu";
    const today = todayLocalDate(timeZone);
    return (
      await listOccurrences({
        localDate: today,
        limit: 200,
        assignedToUserId: personId || undefined,
      })
    ).data;
  }, [personId, connections, user?.profile?.timezone]);

  const { data, isLoading, isRefreshing, error, reload, refresh } = useApiResource(loader);

  const { visible, counts } = useMemo(() => {
    const all = (data?.occurrences || []).filter((item) => item.state !== "cancelled");

    const tally: Record<Filter, number> = {
      all: all.length,
      scheduled: all.filter((item) => item.state === "scheduled").length,
      completed: all.filter((item) => item.state === "completed" || item.state === "unable").length,
      missed: all.filter((item) => item.state === "missed").length,
    };

    const filtered =
      filter === "all"
        ? all
        : filter === "completed"
          ? all.filter((item) => item.state === "completed" || item.state === "unable")
          : all.filter((item) => item.state === filter);

    return { visible: filtered, counts: tally };
  }, [data, filter]);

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
          eyebrow="TODAY"
          title="Tasks"
          subtitle={data ? `${counts.all} scheduled today` : undefined}
          actionIcon="add"
          onAction={() => router.push("/primary/create-task" as never)}
        />

        {/* Filter by care receiver. The list is useless to a caregiver with
            several people if everyone's tasks are mixed together. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-4 -mx-5"
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        >
          <PersonChip
            label="All people"
            selected={!personId}
            onPress={() => setPersonId("")}
          />
          {(connections || []).map((connection) => {
            const user = connection.secondaryUser;
            if (!user) return null;
            return (
              <PersonChip
                key={connection.id}
                label={user.fullName.split(" ")[0] || user.fullName}
                selected={personId === user.id}
                onPress={() => setPersonId(user.id)}
              />
            );
          })}
        </ScrollView>

        {isLoading ? (
          <LoadingState message="Loading today's tasks…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !counts.all ? (
          <EmptyState
            icon="checkmark-done"
            title="No tasks today"
            message="Assign a task to someone you support and it will appear here."
            action={
              <PrimaryButton
                label="Assign a task"
                icon="add"
                onPress={() => router.push("/primary/create-task" as never)}
              />
            }
          />
        ) : (
          <>
            <View className="flex-row flex-wrap gap-2">
              {FILTERS.map(([value, label]) => (
                <View key={value} className="min-w-[22%] flex-1">
                  <ChoiceChip
                    label={`${label} (${counts[value]})`}
                    selected={filter === value}
                    onPress={() => setFilter(value)}
                  />
                </View>
              ))}
            </View>

            {visible.length ? (
              visible.map((occurrence) => (
                <OccurrenceRow key={occurrence.id} occurrence={occurrence} />
              ))
            ) : (
              <EmptyState title="Nothing here" message={`No ${filter} tasks today.`} />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
