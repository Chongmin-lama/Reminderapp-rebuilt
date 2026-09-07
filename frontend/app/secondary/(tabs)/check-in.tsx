import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Card, Screen, SectionTitle } from "@/components/app-ui";
import { AppIcon } from "@/components/app-icon";
import {
  ChoiceChip,
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { fetchTodayCheckIn, submitCheckIn } from "@/services/api/check-ins";
import { ApiClientError } from "@/services/api/client";
import type { CheckInMood } from "@/types/api";

/**
 * Daily check-in.
 *
 * This screen previously collected all five answers into local state and then
 * navigated to a success screen without saving anything. It now loads today's
 * real record and submits to the API.
 *
 * The wire values are stable enum strings; the labels are the friendly text the
 * person reads. Keeping them separate means the UI wording can change without
 * breaking stored history or the report trends built from it.
 */

const MOOD_OPTIONS: [CheckInMood, string, string][] = [
  ["very_good", "Very good", "😄"],
  ["good", "Good", "🙂"],
  ["okay", "Okay", "😐"],
  ["low", "Low", "🙁"],
  ["very_low", "Very low", "😞"],
];

export default function DailyCheckInScreen() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const [mood, setMood] = useState<CheckInMood | "">("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");

    try {
      const response = await fetchTodayCheckIn();
      const { checkIn } = response.data;

      // Pre-fill from today's record so an edit shows what was already said,
      // rather than presenting a blank form the person must redo.
      if (checkIn.answers) {
        setMood(checkIn.answers.mood ?? "");
      }
      setAlreadySubmitted(checkIn.state === "submitted");
    } catch (error) {
      setLoadError(
        error instanceof ApiClientError
          ? error.message
          : "We could not load your check-in. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const complete = Boolean(mood);

  const handleSubmit = async () => {
    if (!complete || isSubmitting) return;
    if (!mood) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const response = await submitCheckIn({
        answers: {
          mood,
        },
        clientRecordedAt: new Date().toISOString(),
      });

      router.push({
        pathname: "/secondary/check-in-success",
        params: {
          mood: response.data.checkIn.answers?.mood || mood,
          localDate: response.data.checkIn.localDate,
          edited: response.data.edited ? "true" : "false",
        },
      } as never);
    } catch (error) {
      setSubmitError(
        error instanceof ApiClientError
          ? error.message
          : "Your check-in could not be saved. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center py-24">
          <ActivityIndicator size="large" color="#123F4A" />
          <Text className="mt-4 text-lg text-[#687572]">
            Loading your check-in…
          </Text>
        </View>
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center py-20">
          <Text className="text-5xl">⚠️</Text>
          <Text className="mt-4 text-center text-xl font-semibold text-brand-text">
            {loadError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={load}
            className="mt-6 min-h-14 items-center justify-center rounded-2xl bg-brand-navy px-8 active:opacity-80"
          >
            <Text className="text-lg font-bold text-white">Try again</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  if (alreadySubmitted) {
    return (
      <Screen>
        <SecondaryPageHeader
          eyebrow="DAILY CHECK-IN"
          title="You checked in today"
          subtitle="Your check-in is complete for today."
          showBack
        />
        <Card>
          <View className="items-center py-6">
            <AppIcon name="checkmark-circle" size={56} color="#2E7D5B" />
            <Text className="mt-4 text-center text-xl font-bold text-brand-text">
              Today’s check-in is done
            </Text>
            <Text className="mt-2 text-center text-base leading-6 text-[#687572]">
              You can check in again tomorrow.
            </Text>
          </View>
        </Card>
        <LargeActionButton
          label="Return home"
          icon="home"
          onPress={() => router.replace("/secondary" as never)}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="DAILY CHECK-IN"
        title="How are you today?"
        subtitle="Choose the answers that feel right. There are no wrong answers."
      />

      <SectionTitle title="Mood" />
      <View className="flex-row flex-wrap gap-2">
        {MOOD_OPTIONS.map(([value, label, emoji]) => (
          <View key={value} className="min-w-[30%]">
            <ChoiceChip
              label={label}
              icon={emoji}
              selected={mood === value}
              onPress={() => setMood(value)}
            />
          </View>
        ))}
      </View>

      {submitError ? (
        <View className="mb-3 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
          <Text className="text-base font-semibold text-brand-error">
            {submitError}
          </Text>
        </View>
      ) : null}

      {!complete ? (
        <Text className="my-5 text-center text-sm font-semibold text-[#687572]">
          Answer the check-in questions to continue.
        </Text>
      ) : null}

      <LargeActionButton
        label={isSubmitting ? "Saving…" : "Finish check-in"}
        icon="checkmark-circle"
        disabled={!complete || isSubmitting}
        onPress={handleSubmit}
      />
    </Screen>
  );
}
