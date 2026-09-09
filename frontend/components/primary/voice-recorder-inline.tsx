import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { PrimaryCard } from "@/components/primary/primary-ui";

/**
 * Optional voice recording embedded in the task create/edit forms.
 *
 * Unlike the standalone voice-reminder screen this component asks for
 * microphone access only when the caregiver actually taps the microphone and
 * keeps the raw recording local: the parent uploads it and sends the asset id
 * as part of create/update, so backing out of the form never orphans a file.
 */

export type PendingVoiceRecording = { uri: string; seconds: number };

type Props = {
  existingId?: string | null;
  onPendingChange: (pending: PendingVoiceRecording | null) => void;
  onRemovedExistingChange: (removed: boolean) => void;
};

const MAX_SECONDS = 30;

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function VoiceRecorderInline({
  existingId,
  onPendingChange,
  onRemovedExistingChange,
}: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [pending, setPending] = useState<PendingVoiceRecording | null>(null);
  const [removedExisting, setRemovedExisting] = useState(false);
  const [error, setError] = useState("");

  const player = useAudioPlayer(pending ? { uri: pending.uri } : null);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startRecording = async () => {
    setError("");
    try {
      let permission = await AudioModule.getRecordingPermissionsAsync();
      if (!permission.granted) {
        permission = await AudioModule.requestRecordingPermissionsAsync();
        if (!permission.granted) {
          setError(
            "Microphone access is needed. Allow it in device settings, then try again.",
          );
          return;
        }
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

      setPending(null);
      onPendingChange(null);
      await recorder.prepareToRecordAsync();
      recorder.record();

      autoStopRef.current = setTimeout(() => {
        stopRecording();
      }, MAX_SECONDS * 1000);
    } catch {
      setError("Recording could not start. Try again.");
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
        Math.round((recorderState.durationMillis || 0) / 1000),
      );
      await recorder.stop();

      if (!recorder.uri || seconds < 1) {
        setError("That recording was too short. Hold on a little longer.");
        return;
      }

      const next = { uri: recorder.uri, seconds: Math.max(1, seconds) };
      setPending(next);
      onPendingChange(next);
    } catch {
      setError("The recording could not be saved. Try again.");
    }
  };

  const removeExisting = () => {
    setRemovedExisting(true);
    onRemovedExistingChange(true);
  };

  const isRecording = recorderState.isRecording;
  const liveSeconds = Math.floor((recorderState.durationMillis || 0) / 1000);
  const displaySeconds = isRecording ? liveSeconds : pending?.seconds || 0;

  return (
    <PrimaryCard>
      <Text className="mb-1 text-sm font-semibold text-brand-text">
        Voice message (optional)
      </Text>
      <Text className="mb-3 text-sm text-[#4E5668]">
        Record a short reminder so it sounds like you, not an alarm. Up to{" "}
        {MAX_SECONDS} seconds.
      </Text>

      {existingId && !removedExisting ? (
        <View className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
          <Text className="text-base font-semibold text-brand-text">
            A voice message is saved
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove the saved voice message"
            onPress={removeExisting}
            className="mt-2 min-h-11 items-start justify-center"
          >
            <Text className="text-base font-semibold text-brand-error">
              Remove recording
            </Text>
          </Pressable>
        </View>
      ) : null}

      {removedExisting && !pending ? (
        <Text className="mb-3 text-sm font-semibold text-brand-error">
          The saved recording will be removed when you save.
        </Text>
      ) : null}

      <View className="items-center">
        <Text className="text-4xl font-semibold tabular-nums text-brand-text">
          {formatTime(displaySeconds)}
        </Text>
        <Text className="mt-1 text-sm font-bold text-[#687572]">
          {isRecording
            ? "Recording… tap again to stop"
            : pending
              ? "Recording ready to review"
              : "Tap the microphone to begin"}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isRecording ? "Stop recording" : "Start recording"
          }
          onPress={isRecording ? stopRecording : startRecording}
          className={`mt-4 h-20 w-20 items-center justify-center rounded-full active:opacity-80 ${
            isRecording ? "bg-brand-error" : "bg-brand-navy"
          }`}
        >
          <AppIcon name={isRecording ? "stop" : "mic"} size={36} color="white" />
        </Pressable>

        {pending ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play the recording back"
            onPress={() => {
              player.seekTo(0);
              player.play();
            }}
            className="mt-4 min-h-11 flex-row items-center justify-center rounded-2xl border border-slate-200 px-5 active:opacity-70"
          >
            <AppIcon name="play" size={18} color="#123F4A" />
            <Text className="ml-2 text-base font-semibold text-brand-text">
              Play it back
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text className="mt-3 text-sm font-semibold text-brand-error">
          {error}
        </Text>
      ) : null}
    </PrimaryCard>
  );
}