import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { CompletionPhoto } from "@/components/completion-photo";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
} from "@/components/primary/primary-ui";
import { ApiClientError } from "@/services/api/client";
import { deleteTask, listOccurrences } from "@/services/api/tasks";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate, localDateDaysBack } from "@/utils/local-date";
import { useApiResource } from "@/hooks/use-api-resource";

/**
 * The caregiver's view of one task's recent history.
 *
 * This is the "completion verification" surface from the Investigation Report's
 * first research gap: not "a reminder was sent" but a dated record of what
 * happened each day, with the timing and any note the person chose to share.
 */

const STATE_LABEL: Record<
  string,
  { label: string; colour: string; icon: string }
> = {
  completed: {
    label: "Completed",
    colour: "#2E7D5B",
    icon: "checkmark-circle",
  },
  unable: {
    label: "Could not do",
    colour: "#687572",
    icon: "information-circle",
  },
  missed: { label: "Missed", colour: "#B4423A", icon: "close-circle" },
  scheduled: { label: "Pending", colour: "#123F4A", icon: "time" },
  cancelled: { label: "Cancelled", colour: "#8A9199", icon: "close-circle" },
};

function dayLabel(localDate: string, timeZone: string) {
  const today = todayLocalDate(timeZone);
  if (localDate === today) return "Today";
  return new Date(`${localDate}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function localTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function PrimaryTaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const loader = useCallback(async () => {
    const timeZone = user?.profile?.timezone || "Asia/Kathmandu";
    const from = localDateDaysBack(timeZone, 13);
    const to = todayLocalDate(timeZone);

    const response = await listOccurrences({
      fromLocalDate: from,
      toLocalDate: to,
      limit: 200,
    });

    // The occurrence list is the queryable surface; filter to this task.
    const forTask = response.data.occurrences.filter(
      (item) => item.taskId === id,
    );
    return forTask.sort((a, b) => b.localDate.localeCompare(a.localDate));
  }, [id, user?.profile?.timezone]);

  const { data, isLoading, error, reload } = useApiResource(loader);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const title = data?.[0]?.title;
  const completed = (data || []).filter(
    (item) => item.state === "completed",
  ).length;
  const missed = (data || []).filter((item) => item.state === "missed").length;
  const resolved = (data || []).filter((item) =>
    ["completed", "unable", "missed"].includes(item.state),
  ).length;

  const confirmDelete = () => {
    if (deleting) return;
    Alert.alert(
      "Delete this task?",
      "This stops all future reminders. If any completion has been recorded, the task is archived and its history is kept for reports.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete task",
          style: "destructive",
          onPress: () => void remove(),
        },
      ],
    );
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteTask(id);
      if (router.canGoBack()) router.back();
      else router.replace("/primary/(tabs)/tasks" as never);
    } catch (caught) {
      setDeleteError(
        caught instanceof ApiClientError
          ? caught.message
          : "The task could not be deleted.",
      );
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <PrimaryHeader
          eyebrow="TASK"
          title={title || "Task"}
          subtitle="The last two weeks of activity."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading task history…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            title="No activity yet"
            message="This task has no recorded occurrences in the last two weeks."
          />
        ) : (
          <>
            <PrimaryCard>
              <View className="flex-row">
                <View className="flex-1 items-center">
                  <Text className="text-2xl font-bold text-brand-success">
                    {completed}
                  </Text>
                  <Text className="text-[10px] font-semibold uppercase text-[#687572]">
                    Done
                  </Text>
                </View>
                <View className="flex-1 items-center">
                  <Text
                    className={`text-2xl font-bold ${missed > 0 ? "text-brand-error" : "text-brand-navy"}`}
                  >
                    {missed}
                  </Text>
                  <Text className="text-[10px] font-semibold uppercase text-[#687572]">
                    Missed
                  </Text>
                </View>
                <View className="flex-1 items-center">
                  <Text className="text-2xl font-bold text-brand-navy">
                    {resolved
                      ? `${Math.round((completed / resolved) * 100)}%`
                      : "—"}
                  </Text>
                  <Text className="text-[10px] font-semibold uppercase text-[#687572]">
                    Rate
                  </Text>
                </View>
              </View>
            </PrimaryCard>

            <PrimaryCard>
              <Text className="mb-2 text-xs font-bold uppercase tracking-[1px] text-[#687572]">
                Day by day
              </Text>

              {data.map((occurrence) => {
                const state =
                  STATE_LABEL[occurrence.state] || STATE_LABEL.scheduled;

                return (
                  <View
                    key={occurrence.id}
                    className="flex-row items-start gap-3 border-b border-slate-100 py-3"
                  >
                    <AppIcon
                      name={state.icon as never}
                      size={20}
                      color={state.colour}
                    />
                    <View className="flex-1">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-sm font-semibold text-brand-text">
                          {dayLabel(occurrence.localDate, user?.profile?.timezone || "Asia/Kathmandu")}
                        </Text>
                        <Text
                          className="text-xs font-semibold"
                          style={{ color: state.colour }}
                        >
                          {state.label}
                        </Text>
                      </View>

                      <Text className="mt-0.5 text-xs text-[#687572]">
                        {occurrence.completion
                          ? `${localTime(occurrence.completion.completedAt)} · ${
                              occurrence.completion.timing === "late"
                                ? "late"
                                : "on time"
                            }`
                          : `Due ${localTime(occurrence.dueAt)}`}
                      </Text>

                      {occurrence.completion?.note ? (
                        <Text className="mt-1 text-sm italic leading-5 text-[#4E5668]">
                          “{occurrence.completion.note}”
                        </Text>
                      ) : occurrence.completion?.noteWithheld ? (
                        <Text className="mt-1 text-xs italic text-[#8A9199]">
                          A note was added but is not shared with you.
                        </Text>
                      ) : null}

                      {occurrence.completion?.imageAssetId ? (
                        <View className="mt-2">
                          <CompletionPhoto
                            assetId={occurrence.completion.imageAssetId}
                          />
                        </View>
                      ) : occurrence.completion?.imageWithheld ? (
                        <Text className="mt-1 text-xs italic text-[#8A9199]">
                          A photo was added but is not shared with you.
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </PrimaryCard>

            <PrimaryButton
              label="Edit task"
              icon="create-outline"
              variant="secondary"
              onPress={() =>
                router.push(`/primary/edit-task?id=${id}` as never)
              }
            />

            <PrimaryButton
              label="Record a voice reminder"
              icon="mic"
              variant="secondary"
              onPress={() =>
                router.push(
                  `/primary/voice-reminder?id=${id}&title=${encodeURIComponent(title || "")}` as never,
                )
              }
            />

            {deleteError ? (
              <Text className="rounded-xl bg-red-50 p-3 font-semibold text-brand-error">
                {deleteError}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete task"
              disabled={deleting}
              onPress={confirmDelete}
              className="flex-row items-center justify-center gap-2"
              style={{ minHeight: 44 }}
            >
              <AppIcon name="trash-outline" size={18} color="#B4423A" />
              <Text className="text-base font-semibold text-[#B4423A]">
                {deleting ? "Deleting…" : "Delete task"}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
