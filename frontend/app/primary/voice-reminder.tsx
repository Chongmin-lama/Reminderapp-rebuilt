import { router, useLocalSearchParams } from "expo-router";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryScreen,
} from "@/components/primary/primary-ui";
import { ApiClientError } from "@/services/api/client";
import { uploadFile } from "@/services/api/files";
import {
  attachVoiceReminder,
  deleteVoiceReminder,
  getVoiceReminder,
} from "@/services/api/voice-reminders";
import type { MediaAsset } from "@/types/api";

/**
 * Voice reminders — the survey's most requested extra feature (33.3%).
 *
 * This screen previously ran a setInterval counter behind a fake waveform and
 * finished with Alert.alert("Voice reminder saved"). Nothing was recorded and
 * nothing was stored.
 *
 * It now records real audio, uploads it, and attaches it to the task. The
 * server caps the length (MAX_VOICE_SECONDS, default 30s); the client enforces
 * the same cap so the person is not allowed to record something that will be
 * rejected after the fact.
 */

const MAX_SECONDS = 30;

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function PrimaryVoiceReminderScreen() {
  const { id: taskId, title } = useLocalSearchParams<{ id?: string; title?: string }>();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedSeconds, setRecordedSeconds] = useState(0);
  const [existing, setExisting] = useState<MediaAsset | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const player = useAudioPlayer(recordedUri ? { uri: recordedUri } : null);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------ setup ------------------------------ */

  useEffect(() => {
    (async () => {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPermissionDenied(true);
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    })();

    return () => {
      if (autoStopRef.current) clearTimeout(autoStopRef.current);
    };
  }, []);

  const loadExisting = useCallback(async () => {
    if (!taskId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const response = await getVoiceReminder(taskId);
      setExisting(response.data.voiceReminder);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "We could not check for an existing recording."
      );
    } finally {
      setIsLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  /* ---------------------------- recording ---------------------------- */

  const startRecording = async () => {
    setError("");
    setRecordedUri(null);
    setRecordedSeconds(0);

    try {
      await recorder.prepareToRecordAsync();
      recorder.record();

      // Hard stop at the server's limit so a long recording is never made and
      // then rejected on upload.
      autoStopRef.current = setTimeout(() => {
        stopRecording();
      }, MAX_SECONDS * 1000);
    } catch {
      setError("Recording could not start. Check microphone access and try again.");
    }
  };

  const stopRecording = async () => {
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }

    try {
      const seconds = Math.min(
        MAX_SECONDS,
        Math.round((recorderState.durationMillis || 0) / 1000)
      );
      await recorder.stop();

      if (!recorder.uri || seconds < 1) {
        setError("That recording was too short. Hold on a little longer.");
        return;
      }

      setRecordedUri(recorder.uri);
      setRecordedSeconds(Math.max(1, seconds));
    } catch {
      setError("The recording could not be saved. Please try again.");
    }
  };

  /* ------------------------------ saving ----------------------------- */

  const handleSave = async () => {
    if (!recordedUri || !taskId || isSaving) return;

    setIsSaving(true);
    setError("");

    try {
      const asset = await uploadFile({
        uri: recordedUri,
        purpose: "voice_reminder",
        mimeType: "audio/mp4",
        fileName: "voice-reminder.m4a",
        durationSeconds: recordedSeconds,
      });

      await attachVoiceReminder(taskId, asset.id);
      router.back();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "The recording could not be saved. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteExisting = async () => {
    if (!taskId) return;
    setIsSaving(true);
    setError("");

    try {
      await deleteVoiceReminder(taskId);
      setExisting(null);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError ? caught.message : "The recording could not be removed."
      );
    } finally {
      setIsSaving(false);
    }
  };

  /* ------------------------------- views ----------------------------- */

  if (permissionDenied) {
    return (
      <PrimaryScreen>
        <PrimaryHeader
          eyebrow="VOICE REMINDER"
          title="Microphone needed"
          subtitle="Voice reminders need permission to use the microphone."
        />
        <PrimaryCard>
          <Text className="text-base leading-6 text-[#4E5668]">
            Allow microphone access for this app in your device settings, then come back and try
            again.
          </Text>
        </PrimaryCard>
        <PrimaryButton label="Go back" onPress={() => router.back()} />
      </PrimaryScreen>
    );
  }

  const isRecording = recorderState.isRecording;
  const liveSeconds = Math.floor((recorderState.durationMillis || 0) / 1000);
  const displaySeconds = isRecording ? liveSeconds : recordedSeconds;

  return (
    <PrimaryScreen>
      <PrimaryHeader
        eyebrow="VOICE REMINDER"
        title="Record a message"
        subtitle={`Speak calmly and clearly. Up to ${MAX_SECONDS} seconds.`}
      />

      {title ? (
        <PrimaryCard className="bg-brand-aqua">
          <Text className="text-xs font-semibold tracking-[1.5px] text-brand-navy">
            FOR THIS TASK
          </Text>
          <Text className="mt-1 text-lg font-semibold text-brand-text">{title}</Text>
        </PrimaryCard>
      ) : null}

      {isLoading ? (
        <PrimaryCard className="items-center py-10">
          <ActivityIndicator size="large" color="#123F4A" />
        </PrimaryCard>
      ) : existing && !recordedUri ? (
        <PrimaryCard>
          <Text className="text-base font-semibold text-brand-text">
            A voice reminder is already saved
          </Text>
          <Text className="mt-1 text-sm text-[#4E5668]">
            {existing.durationSeconds
              ? `${formatTime(existing.durationSeconds)} long.`
              : "Saved recording."}{" "}
            Recording a new one will replace it.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove the saved voice reminder"
            onPress={handleDeleteExisting}
            disabled={isSaving}
            className="mt-4 min-h-12 items-center justify-center rounded-2xl border border-brand-error/40 active:opacity-70"
          >
            <Text className="text-base font-semibold text-brand-error">Remove recording</Text>
          </Pressable>
        </PrimaryCard>
      ) : null}

      <PrimaryCard className="items-center px-5 py-8">
        <Text className="text-4xl font-semibold tabular-nums text-brand-text">
          {formatTime(displaySeconds)}
        </Text>
        <Text className="mt-2 text-sm font-bold text-[#687572]">
          {isRecording
            ? "Recording… tap again to stop"
            : recordedUri
              ? "Recording ready to review"
              : "Tap the microphone to begin"}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isRecording ? "Stop recording" : "Start recording"}
          onPress={isRecording ? stopRecording : startRecording}
          className={`mt-6 h-24 w-24 items-center justify-center rounded-full active:opacity-80 ${
            isRecording ? "bg-brand-error" : "bg-brand-navy"
          }`}
        >
          <AppIcon name={isRecording ? "stop" : "mic"} size={44} color="white" />
        </Pressable>

        {recordedUri ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play the recording back"
            onPress={() => {
              player.seekTo(0);
              player.play();
            }}
            className="mt-6 min-h-12 flex-row items-center justify-center rounded-2xl border border-slate-200 px-6 active:opacity-70"
          >
            <AppIcon name="play" size={20} color="#123F4A" />
            <Text className="ml-2 text-base font-semibold text-brand-text">Play it back</Text>
          </Pressable>
        ) : null}
      </PrimaryCard>

      {error ? (
        <View className="mb-3 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
          <Text className="text-sm font-semibold text-brand-error">{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        label={isSaving ? "Saving…" : "Save voice reminder"}
        onPress={handleSave}
        disabled={!recordedUri || !taskId}
        busy={isSaving}
      />
    </PrimaryScreen>
  );
}
