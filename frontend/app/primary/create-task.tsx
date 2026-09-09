import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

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
import { listConnections } from "@/services/api/care-connections";
import { ApiClientError } from "@/services/api/client";
import { uploadFile } from "@/services/api/files";
import { createTask } from "@/services/api/tasks";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import type { TaskCategory } from "@/types/api";

/**
 * Task creation.
 *
 * Previously validated nothing and finished with a navigation to a success
 * screen; no task was created. It now posts to the API and the server
 * materialises the dated occurrences.
 */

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

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "08:30" to minutes past midnight. */
function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export default function CreateTaskScreen() {
  const { user } = useAuth();
  const loader = useCallback(async () => (await listConnections()).data, []);
  const { data, isLoading, error, reload } = useApiResource(loader);

  const [assignedToUserId, setAssignedToUserId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("general");
  const [priority, setPriority] = useState<"normal" | "high">("normal");
  const [startTime, setStartTime] = useState("08:00");
  const [dueWithin, setDueWithin] = useState("60");
  const [repeat, setRepeat] = useState("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [voicePending, setVoicePending] = useState<PendingVoiceRecording | null>(
    null,
  );

  const people = useMemo(
    () => (data?.connections || []).filter((item) => item.status === "active"),
    [data],
  );

  // Preselect when there is only one care receiver: making the caregiver pick
  // from a list of one is pointless friction.
  const effectiveAssignee =
    assignedToUserId ||
    (people.length === 1 ? people[0].secondaryUser?.id || "" : "");

  const startMinute = parseTime(startTime);
  const canSubmit = Boolean(
    effectiveAssignee && title.trim() && startMinute !== null && !isSubmitting,
  );

  // The backend defaults to Asia/Kathmandu when no timezone is supplied, so a
  // task set for "11:39" is stored as 11:39 Kathmandu time. With no timezone
  // the occurrence's dueAt lands in the wrong instant and the missed-task job
  // fires early (the 11:36-vs-11:39 email bug). Prefer the anchored person's
  // timezone, then the caregiver's own profile zone.
  const taskTimezone =
    people.find((item) => item.secondaryUser?.id === effectiveAssignee)
      ?.secondaryUser?.timezone || user?.profile?.timezone || "Asia/Kathmandu";

  const toggleWeekday = (day: number) => {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day].sort(),
    );
  };

  const handleSubmit = async () => {
    if (!canSubmit || startMinute === null) return;

    setIsSubmitting(true);
    setSubmitError("");
    setFieldErrors({});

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
      let voiceAssetId: string | undefined;
      if (voicePending) {
        const asset = await uploadFile({
          uri: voicePending.uri,
          purpose: "voice_reminder",
          mimeType: "audio/mp4",
          fileName: "voice-reminder.m4a",
          durationSeconds: voicePending.seconds,
        });
        voiceAssetId = asset.id;
      }

const created = await createTask({
        assignedToUserId: effectiveAssignee,
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        priority,
        voiceAssetId,
        schedule: {
          startLocalDate: todayLocalDate(taskTimezone),
          startMinute,
          dueOffsetMinutes: Number(dueWithin) || 60,
          timezone: taskTimezone,
          recurrence,
        },
      });

      const receiverName = people.find(
        (item) => item.secondaryUser?.id === effectiveAssignee,
      )?.secondaryUser?.fullName;

      router.replace({
        pathname: "/primary/task-created-success",
        params: {
          id: created.data.task.id,
          title: title.trim(),
          receiverName: receiverName || "",
          startTime,
        },
      } as never);
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setSubmitError(caught.message);
        setFieldErrors(caught.fieldErrors || {});
      } else {
        setSubmitError("The task could not be created. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <PrimaryHeader
          eyebrow="NEW TASK"
          title="Assign a task"
          subtitle="They will get a reminder at the time you choose."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading your care network…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !people.length ? (
          <PrimaryCard>
            <Text className="text-base font-semibold text-brand-text">
              No one to assign this to
            </Text>
            <Text className="mt-1 text-sm text-[#4E5668]">
              Add the person you support before creating tasks.
            </Text>
            <View className="mt-4">
              <PrimaryButton
                label="Add a care receiver"
                icon="person-add-outline"
                onPress={() =>
                  router.replace("/primary/add-secondary" as never)
                }
              />
            </View>
          </PrimaryCard>
        ) : (
          <>
            {people.length > 1 ? (
              <PrimaryCard>
                <Text className="mb-3 text-sm font-semibold text-brand-text">
                  Who is this for?
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {people.map((connection) => (
                    <ChoiceChip
                      key={connection.id}
                      label={
                        connection.secondaryUser?.fullName || "Care receiver"
                      }
                      selected={
                        effectiveAssignee === connection.secondaryUser?.id
                      }
                      onPress={() =>
                        setAssignedToUserId(connection.secondaryUser?.id || "")
                      }
                    />
                  ))}
                </View>
              </PrimaryCard>
            ) : null}

            <PrimaryCard>
              <Text className="mb-2 text-sm font-semibold text-brand-text">
                Task title
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="For example: Take morning tablet"
                placeholderTextColor="#7A8190"
                maxLength={120}
                className="min-h-12 rounded-xl border border-slate-200 px-4 text-base text-brand-text"
              />
              {fieldErrors.title ? (
                <Text className="mt-1 text-sm font-semibold text-brand-error">
                  {fieldErrors.title}
                </Text>
              ) : null}

              <Text className="mb-2 mt-4 text-sm font-semibold text-brand-text">
                Instructions (optional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Anything they should know"
                placeholderTextColor="#7A8190"
                multiline
                maxLength={1000}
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
                hint="Choose the time using the clock wheel."
              />

              <Text className="mb-2 mt-4 text-sm font-semibold text-brand-text">
                Allow this many minutes to finish
              </Text>
              <TextInput
                value={dueWithin}
                onChangeText={setDueWithin}
                keyboardType="number-pad"
                maxLength={4}
                className="min-h-12 rounded-xl border border-slate-200 px-4 text-base text-brand-text"
              />
              <Text className="mt-1 text-xs text-[#687572]">
                After this, the task counts as missed and you are alerted.
              </Text>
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
                    {WEEKDAY_LABELS.map((label, index) => (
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
              existingId={null}
              onPendingChange={(pending) => setVoicePending(pending)}
              onRemovedExistingChange={() => {}}
            />

            {submitError ? (
              <View className="rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
                <Text className="text-sm font-semibold text-brand-error">
                  {submitError}
                </Text>
              </View>
            ) : null}

            <PrimaryButton
              label="Create task"
              icon="add"
              onPress={handleSubmit}
              disabled={!canSubmit}
              busy={isSubmitting}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
