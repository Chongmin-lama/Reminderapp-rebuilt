import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import { TimeWheelField } from "@/components/time-wheel-field";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
} from "@/components/primary/primary-ui";
import VoiceRecorderInline, {
  type PendingVoiceRecording,
} from "@/components/primary/voice-recorder-inline";
import { ChoiceChip } from "@/components/secondary-ui";
import { ApiClientError } from "@/services/api/client";
import { uploadFile } from "@/services/api/files";
import { getTask, updateTask, deleteTask } from "@/services/api/tasks";
import { useApiResource } from "@/hooks/use-api-resource";
import type { TaskCategory } from "@/types/api";

const CATEGORIES: [TaskCategory, string][] = [
  ["medication", "Medication"],
  ["meal", "Meal"],
  ["exercise", "Exercise"],
  ["appointment", "Appointment"],
  ["household", "Household"],
  ["personal_care", "Personal care"],
  ["general", "General"],
];
const REPEATS: [string, string][] = [
  ["none", "One time"],
  ["daily", "Every day"],
  ["weekdays", "Weekdays"],
  ["weekly", "Every week"],
  ["monthly", "Every month"],
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
function parseTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export default function EditTaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loader = useCallback(async () => (await getTask(id)).data.task, [id]);
  const { data: task, isLoading, error, reload } = useApiResource(loader);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("general");
  const [priority, setPriority] = useState<"normal" | "high">("normal");
  const [startTime, setStartTime] = useState("08:00");
  const [dueWithin, setDueWithin] = useState("60");
  const [repeat, setRepeat] = useState("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [existingVoiceId, setExistingVoiceId] = useState<string | null>(null);
  const [voicePending, setVoicePending] = useState<PendingVoiceRecording | null>(
    null,
  );
  const [removedExisting, setRemovedExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description || "");
    setCategory(task.category || "general");
    setPriority(task.priority || "normal");
    setStartTime(formatTime(task.schedule.startMinute));
    setDueWithin(String(task.schedule.dueOffsetMinutes ?? 60));
    setRepeat(task.schedule.recurrence?.frequency || "none");
    setWeekdays(task.schedule.recurrence?.weekdays || [1, 2, 3, 4, 5]);
    setExistingVoiceId(task.reminderPolicy?.presentation?.voiceAssetId ?? null);
  }, [task]);

  const toggleWeekday = (day: number) => {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day].sort(),
    );
  };

  const save = async () => {
    if (!task || !title.trim() || saving) return;
    setSaving(true);
    setSaveError("");
    const recurrence =
      repeat === "none"
        ? { frequency: "none" as const }
        : repeat === "daily"
          ? { frequency: "daily" as const, interval: 1 }
          : repeat === "weekdays"
            ? {
                frequency: "weekly" as const,
                interval: 1,
                weekdays: [1, 2, 3, 4, 5],
              }
            : repeat === "weekly"
              ? { frequency: "weekly" as const, interval: 1, weekdays }
              : { frequency: "monthly" as const, interval: 1 };
    try {
      let voiceAssetId: string | null | undefined;
      if (voicePending) {
        const asset = await uploadFile({
          uri: voicePending.uri,
          purpose: "voice_reminder",
          mimeType: "audio/mp4",
          fileName: "voice-reminder.m4a",
          durationSeconds: voicePending.seconds,
        });
        voiceAssetId = asset.id;
      } else if (removedExisting) {
        voiceAssetId = null;
      }

      await updateTask(task.id, {
        assignedToUserId: task.assignedToUserId,
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        priority,
        requireCompletionImage: task.requireCompletionImage,
        voiceAssetId,
        schedule: {
          timezone: task.schedule.timezone,
          startLocalDate: task.schedule.startLocalDate,
          startMinute: parseTime(startTime),
          dueOffsetMinutes: Number(dueWithin) || 0,
          recurrence,
        },
      });
      router.replace(`/primary/task/${task.id}` as never);
    } catch (caught) {
      setSaveError(
        caught instanceof ApiClientError
          ? caught.message
          : "The task could not be updated.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!task || deleting) return;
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
    if (!task) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteTask(task.id);
      goHome();
    } catch (caught) {
      setDeleteError(
        caught instanceof ApiClientError
          ? caught.message
          : "The task could not be deleted.",
      );
      setDeleting(false);
    }
  };

  const goHome = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/primary/(tabs)/tasks" as never);
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <PrimaryHeader
          eyebrow="EDIT TASK"
          title="Update task"
          subtitle="Changes apply to future reminders."
          showBack
        />
        {isLoading ? (
          <LoadingState message="Loading task…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : task ? (
          <>
            <PrimaryCard>
              <Text className="mb-2 text-sm font-semibold text-brand-text">
                Task title
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                className="min-h-12 rounded-xl border border-slate-200 px-4 text-base text-brand-text"
              />
              <Text className="mb-2 mt-4 text-sm font-semibold text-brand-text">
                Instructions (optional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                multiline
                className="min-h-20 rounded-xl border border-slate-200 p-4 text-base text-brand-text"
                textAlignVertical="top"
              />
            </PrimaryCard>
            <PrimaryCard>
              <Text className="mb-3 text-sm font-semibold text-brand-text">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {CATEGORIES.map(([value, label]) => (
                  <View key={value} style={{ width: "48%" }}>
                    <ChoiceChip
                      label={label}
                      selected={category === value}
                      onPress={() => setCategory(value)}
                    />
                  </View>
                ))}
              </View>
              <Text className="mb-3 mt-4 text-sm font-semibold text-brand-text">
                Priority
              </Text>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <ChoiceChip
                    label="Normal"
                    selected={priority === "normal"}
                    onPress={() => setPriority("normal")}
                  />
                </View>
                <View className="flex-1">
                  <ChoiceChip
                    label="Important"
                    selected={priority === "high"}
                    onPress={() => setPriority("high")}
                  />
                </View>
              </View>
            </PrimaryCard>
            <PrimaryCard>
              <TimeWheelField
                label="Time of day"
                value={startTime}
                onChange={setStartTime}
              />
              <Text className="mb-2 mt-4 text-sm font-semibold text-brand-text">
                Allow this many minutes to finish
              </Text>
              <TextInput
                value={dueWithin}
                onChangeText={setDueWithin}
                keyboardType="number-pad"
                className="min-h-12 rounded-xl border border-slate-200 px-4 text-base text-brand-text"
              />
            </PrimaryCard>
            <PrimaryCard>
              <Text className="mb-3 text-sm font-semibold text-brand-text">
                Repeat
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {REPEATS.map(([value, label]) => (
                  <View key={value} style={{ width: "48%" }}>
                    <ChoiceChip
                      label={label}
                      selected={repeat === value}
                      onPress={() => setRepeat(value)}
                    />
                  </View>
                ))}
              </View>
              {repeat === "weekly" ? (
                <>
                  <Text className="mb-2 mt-4 text-sm font-semibold text-brand-text">
                    Which days?
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {WEEKDAYS.map((label, index) => (
                      <ChoiceChip
                        key={label}
                        label={label}
                        selected={weekdays.includes(index + 1)}
                        onPress={() => toggleWeekday(index + 1)}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </PrimaryCard>
            <VoiceRecorderInline
              existingId={existingVoiceId && !removedExisting ? existingVoiceId : null}
              onPendingChange={(pending) => setVoicePending(pending)}
              onRemovedExistingChange={setRemovedExisting}
            />

            {saveError ? (
              <Text className="mb-3 rounded-xl bg-red-50 p-3 font-semibold text-brand-error">
                {saveError}
              </Text>
            ) : null}
            <PrimaryButton
              label={saving ? "Saving…" : "Save changes"}
              icon="checkmark"
              onPress={save}
              disabled={!title.trim() || saving}
              busy={saving}
            />
            {deleteError ? (
              <Text className="mt-3 rounded-xl bg-red-50 p-3 font-semibold text-brand-error">
                {deleteError}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete task"
              disabled={deleting}
              onPress={confirmDelete}
              className="mt-2 flex-row items-center justify-center gap-2"
              style={{ minHeight: 44 }}
            >
              <AppIcon name="trash-outline" size={18} color="#B4423A" />
              <Text className="text-base font-semibold text-[#B4423A]">
                {deleting ? "Deleting…" : "Delete task"}
              </Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
