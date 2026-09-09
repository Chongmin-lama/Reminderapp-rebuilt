import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";

import { AppIcon } from "@/components/app-icon";
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states";
import {
  ChoiceChip,
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { ApiClientError } from "@/services/api/client";
import { fileAuthHeaders, fileUrl, uploadFile } from "@/services/api/files";
import { getVoiceReminder } from "@/services/api/voice-reminders";
import { scheduleLocalSnoozeReminder } from "@/services/device/use-device-registration";
import {
  completeOccurrence,
  listOccurrences,
  snoozeOccurrence,
} from "@/services/api/tasks";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/services/auth/auth-context";
import { todayLocalDate } from "@/utils/local-date";
import type { TaskOccurrence } from "@/types/api";

/**
 * Task detail and completion.
 *
 * This is where the Investigation Report's first research gap is actually
 * closed: existing apps "only alert with no proof". Marking a task here writes
 * a real completion record with a server-side timestamp.
 *
 * "Could not do it" is a first-class option, not a failure path. An honest
 * "I felt dizzy so I sat down" is useful care information, and forcing the
 * choice between lying and staying silent would make the record less truthful.
 */

function localTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** A stable id so a retry after a dropped connection cannot double-complete. */
function createMutationId() {
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export default function SecondaryTaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState<"completed" | "unable">("completed");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [mutationId] = useState(createMutationId);

  // --- Photo proof state ---
  const [image, setImage] = useState<{ uri: string; assetId: string } | null>(
    null,
  );
  const [isUploading, setIsUploading] = useState(false);

  const loader = useCallback(async () => {
    const today = todayLocalDate(user?.profile?.timezone || "Asia/Kathmandu");
    const response = await listOccurrences({ localDate: today });
    return response.data.occurrences.find((item) => item.id === id) || null;
  }, [id, user?.profile?.timezone]);

  const {
    data: occurrence,
    isLoading,
    error,
    reload,
    setData,
  } = useApiResource<TaskOccurrence | null>(loader);

  // --- Voice reminder state ---
  const [voiceSource, setVoiceSource] = useState<{
    uri: string;
    headers?: Record<string, string>;
  } | null>(null);
  const [isVoiceLoading, setIsVoiceLoading] = useState(false);
  const [isVoicePlaying, setIsVoicePlaying] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const voicePlayerRef = useRef<{
    play: () => void;
    pause: () => void;
    remove: () => void;
  } | null>(null);
  const autoPlayedRef = useRef(false);

  useEffect(() => {
    if (!occurrence) return;
    let cancelled = false;
    setIsVoiceLoading(true);
    setVoiceError("");

    (async () => {
      try {
        const { data } = await getVoiceReminder(occurrence.taskId);
        if (cancelled) return;
        if (!data.voiceReminder) {
          setVoiceSource(null);
          return;
        }
        // Download to the cache once, then play the local file. Playing local
        // audio is far more reliable than streaming a URL with auth headers.
        const authHeaders = await fileAuthHeaders();
        const localUri = `${FileSystem.cacheDirectory}voice-task-${occurrence.taskId}.m4a`;
        const result = await FileSystem.downloadAsync(
          fileUrl(data.voiceReminder.id),
          localUri,
          {
            headers: authHeaders.authorization
              ? { authorization: authHeaders.authorization }
              : {},
          },
        );
        if (cancelled) return;
        if (result.status >= 400) {
          setVoiceSource(null);
          setVoiceError("The voice reminder could not be loaded.");
          return;
        }
        setVoiceSource({ uri: result.uri });
      } catch {
        if (!cancelled) {
          setVoiceSource(null);
          setVoiceError("The voice reminder could not be loaded.");
        }
      } finally {
        if (!cancelled) setIsVoiceLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      voicePlayerRef.current?.pause();
      setIsVoicePlaying(false);
    };
  }, [occurrence?.id, occurrence?.taskId]);

  async function playVoice() {
    if (!voiceSource) return;
    try {
      const Audio = await import("expo-audio");
      await Audio.setAudioModeAsync({ playsInSilentMode: true });

      // A finished player will not replay; always start a fresh instance so the
      // recording can be heard again on later taps.
      voicePlayerRef.current?.remove();
      const player = Audio.createAudioPlayer({
        uri: voiceSource.uri,
        headers: voiceSource.headers,
      });
      player.addListener("playbackStatusUpdate", (status) => {
        if (status.didJustFinish) setIsVoicePlaying(false);
      });
      voicePlayerRef.current = player as unknown as {
        play: () => void;
        pause: () => void;
        remove: () => void;
      };
      player.play();
      setIsVoicePlaying(true);
      setVoiceError("");
    } catch {
      setVoiceError("The voice reminder could not be played.");
    }
  }

  function stopVoice() {
    voicePlayerRef.current?.pause();
    setIsVoicePlaying(false);
  }

  // Play the recorded voice automatically when the care receiver opens a task
  // that has already reached its due time and has not been recorded yet.
  useEffect(() => {
    if (
      !occurrence ||
      !voiceSource ||
      autoPlayedRef.current ||
      occurrence.state === "completed" ||
      occurrence.state === "unable"
    ) {
      return;
    }
    const wasDue = new Date(occurrence.dueAt).getTime() <= Date.now();
    if (!wasDue) return;
    autoPlayedRef.current = true;
    playVoice();
  }, [occurrence?.id, occurrence?.state, voiceSource?.uri]);

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setActionError("We need access to your photos to add an image.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const pickedAsset = result.assets[0];
    const uri = pickedAsset.uri;
    const mimeType = pickedAsset.mimeType || "image/jpeg";
    const extension = mimeType.split("/")[1] || "jpg";
    const fileName = pickedAsset.fileName || `completion-${Date.now()}.${extension}`;

    setIsUploading(true);
    setActionError("");

    try {
      const uploaded = await uploadFile({
        uri,
        purpose: "completion_proof",
        mimeType,
        fileName,
      });
      setImage({ uri, assetId: uploaded.id });
    } catch (caught) {
      setActionError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not upload that photo. Please try again.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = () => setImage(null);

  const handleSubmit = async () => {
    if (!occurrence || isSubmitting) return;

    setIsSubmitting(true);
    setActionError("");

    try {
      const response = await completeOccurrence(occurrence.id, {
        outcome,
        note: note.trim() || undefined,
        imageAssetId: image?.assetId,
        clientMutationId: mutationId,
        clientRecordedAt: new Date().toISOString(),
      });

      setData(response.data.occurrence);
      router.replace({
        pathname: "/secondary/task-complete-success",
        params: { title: occurrence.title || "" },
      } as never);
    } catch (caught) {
      setActionError(
        caught instanceof ApiClientError
          ? caught.message
          : "We could not save that. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSnooze = async (minutes: number) => {
    if (!occurrence || isSubmitting) return;

    setIsSubmitting(true);
    setActionError("");

    try {
      const response = await snoozeOccurrence(occurrence.id, minutes);
      await scheduleLocalSnoozeReminder({
        id: occurrence.id,
        title: occurrence.title,
        snoozedUntil: response.data.occurrence.snoozedUntil,
      });
      router.replace({
        pathname: "/secondary/tasks",
        params: { snoozed: "30" },
      } as never);
    } catch (caught) {
      setActionError(
        caught instanceof ApiClientError
          ? caught.message
          : "We could not snooze that.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const alreadyRecorded =
    occurrence?.state === "completed" || occurrence?.state === "unable";

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "bottom", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SecondaryPageHeader
          eyebrow="TASK DETAILS"
          title="Task"
          subtitle="Review this task or record what happened."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading this task…" size="large" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} size="large" />
        ) : !occurrence ? (
          <EmptyState
            title="This task is not here"
            message="It may have been changed or removed. Go back to see today's list."
            size="large"
            action={
              <LargeActionButton
                label="Back to my tasks"
                variant="secondary"
                onPress={() => router.back()}
              />
            }
          />
        ) : (
          <>
            <View className="mb-6">
              <Text className="text-lg font-semibold text-[#4E5668]">
                {localTime(occurrence.scheduledStartAt)} · due by{" "}
                {localTime(occurrence.dueAt)}
              </Text>
              <Text className="mt-2 text-3xl font-bold leading-9 text-brand-text">
                {occurrence.title}
              </Text>
            </View>

            {isVoiceLoading ? (
              <View className="mb-5 flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#687572" />
                <Text className="text-sm text-[#687572]">
                  Loading voice reminder…
                </Text>
              </View>
            ) : voiceSource ? (
              <Pressable
                onPress={isVoicePlaying ? stopVoice : playVoice}
                accessibilityRole="button"
                accessibilityLabel={
                  isVoicePlaying
                    ? "Stop the voice reminder"
                    : "Play the voice reminder"
                }
                className="mb-5 flex-row items-center gap-3 rounded-2xl border-2 border-brand-primary bg-white p-4 active:opacity-80"
              >
                <AppIcon
                  name={isVoicePlaying ? "pause" : "volume-high"}
                  size={28}
                  color="#293681"
                />
                <Text className="flex-1 text-base font-semibold text-brand-text">
                  {isVoicePlaying
                    ? "Playing voice reminder…"
                    : "Play voice reminder"}
                </Text>
                {isVoicePlaying ? (
                  <View className="rounded-xl bg-brand-primary/10 px-3 py-1">
                    <Text className="text-sm font-semibold text-brand-navy">
                      Live
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : voiceError ? (
              <Text className="mb-5 text-sm text-brand-error">{voiceError}</Text>
            ) : null}

            {alreadyRecorded ? (
              <View className="rounded-2xl border-2 border-brand-success bg-brand-success/10 p-6">
                <View className="flex-row items-center gap-3">
                  <AppIcon name="checkmark-circle" size={36} color="#2E7D5B" />
                  <Text className="flex-1 text-xl font-bold text-brand-text">
                    {occurrence.state === "completed"
                      ? "All done"
                      : "Marked as could not do"}
                  </Text>
                </View>

                <Text className="mt-3 text-base leading-6 text-[#4E5668]">
                  Recorded at {localTime(occurrence.completion?.completedAt)}
                  {occurrence.completion?.timing === "late"
                    ? ", a little after the time."
                    : "."}
                </Text>

                {occurrence.completion?.note ? (
                  <Text className="mt-2 text-base italic leading-6 text-[#4E5668]">
                    “{occurrence.completion.note}”
                  </Text>
                ) : null}

                <View className="mt-5">
                  <LargeActionButton
                    label="Back to my tasks"
                    variant="secondary"
                    onPress={() => router.back()}
                  />
                </View>
              </View>
            ) : (
              <>
                <Text className="mb-3 text-xl font-semibold text-brand-text">
                  Have you done this?
                </Text>

                <View className="mb-5 flex-row gap-3">
                  <View className="flex-1">
                    <ChoiceChip
                      label="Yes, done"
                      iconName="checkmark-circle"
                      selected={outcome === "completed"}
                      onPress={() => setOutcome("completed")}
                    />
                  </View>
                  <View className="flex-1">
                    <ChoiceChip
                      label="Could not"
                      iconName="close-circle"
                      selected={outcome === "unable"}
                      onPress={() => setOutcome("unable")}
                    />
                  </View>
                </View>

                <Text className="mb-2 text-xl font-semibold text-brand-text">
                  Add a note {outcome === "unable" ? "" : "(optional)"}
                </Text>
                <Text className="mb-3 text-base leading-6 text-[#687572]">
                  {outcome === "unable"
                    ? "Telling them why helps. There is nothing wrong with saying you could not."
                    : "You can say how it went if you would like to."}
                </Text>

                <TextInput
                  multiline
                  maxLength={200}
                  value={note}
                  onChangeText={setNote}
                  placeholder="Write a short note…"
                  placeholderTextColor="#7A8190"
                  className="min-h-28 rounded-2xl border-2 border-slate-200 bg-white p-4 text-lg leading-7 text-brand-text"
                  textAlignVertical="top"
                />

                {/* --- Photo proof --- */}
                <Text className="mb-2 mt-5 text-xl font-semibold text-brand-text">
                  Add a photo (optional)
                </Text>
                <Text className="mb-3 text-base leading-6 text-[#687572]">
                  A picture can help show how it went.
                </Text>

                {image ? (
                  <View key="photo-preview"  className="relative mb-2">
                    <Image
                      source={{ uri: image.uri }}
                      className="h-40 w-full rounded-2xl"
                      resizeMode="cover"
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove photo"
                      onPress={handleRemoveImage}
                      className="absolute right-2 top-2 h-9 w-9 items-center justify-center rounded-full bg-black/60"
                    >
                      <AppIcon name="close" size={20} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                   key="photo-placeholder"
                    accessibilityRole="button"
                    accessibilityLabel="Add a photo"
                    onPress={handlePickImage}
                    disabled={isUploading}
                    className="mb-2 h-32 items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white"
                  >
                    {isUploading ? (
                      <ActivityIndicator />
                    ) : (
                      <>
                        <AppIcon name="camera-outline" size={28} color="#7A8190" />
                        <Text className="mt-2 text-base text-[#7A8190]">
                          Tap to add a photo
                        </Text>
                      </>
                    )}
                  </Pressable>
                )}

                {actionError ? (
                  <View className="mt-4 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
                    <Text className="text-base font-semibold text-brand-error">
                      {actionError}
                    </Text>
                  </View>
                ) : null}

                <View className="mt-6 gap-3">
                  <LargeActionButton
                    label={
                      isSubmitting
                        ? "Saving…"
                        : outcome === "completed"
                          ? "Mark as done"
                          : "Save this"
                    }
                    icon="checkmark-circle"
                    disabled={isSubmitting || isUploading}
                    onPress={handleSubmit}
                  />

                  {/* Snoozing moves the reminder, not the deadline: the task can
                      still become missed, so accountability is unaffected. */}
                  <LargeActionButton
                    label="Remind me in 30 minutes"
                    icon="time"
                    variant="secondary"
                    disabled={isSubmitting || occurrence.snoozeCount >= 3}
                    onPress={() => handleSnooze(30)}
                  />

                  {occurrence.snoozeCount > 0 ? (
                    <Text className="text-center text-base text-[#687572]">
                      Snoozed {occurrence.snoozeCount} time
                      {occurrence.snoozeCount === 1 ? "" : "s"} already.
                    </Text>
                  ) : null}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}