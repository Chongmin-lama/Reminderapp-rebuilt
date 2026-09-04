import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { Card, Screen, SectionTitle } from "@/components/app-ui";
import {
  ChoiceChip,
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { fetchTodayCheckIn, submitCheckIn } from "@/services/api/check-ins";
import { ApiClientError } from "@/services/api/client";
import type {
  CheckInActivities,
  CheckInAnswers,
  CheckInEnergy,
  CheckInMood,
  CheckInSleep,
  CheckInStress,
} from "@/types/api";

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

const ENERGY_OPTIONS: [CheckInEnergy, string][] = [
  ["high", "High"],
  ["normal", "Normal"],
  ["low", "Low"],
];

const SLEEP_OPTIONS: [CheckInSleep, string][] = [
  ["good", "Good"],
  ["average", "Average"],
  ["poor", "Poor"],
];

const STRESS_OPTIONS: [CheckInStress, string][] = [
  ["not_stressed", "Not stressed"],
  ["slightly_stressed", "Slightly stressed"],
  ["very_stressed", "Very stressed"],
];

const ACTIVITY_OPTIONS: [CheckInActivities, string][] = [
  ["completed", "Completed"],
  ["partially_completed", "Partly completed"],
  ["not_completed", "Not completed"],
];

function ChoiceRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][];
  value: T | "";
  onChange: (value: T) => void;
}) {
  return (
    <View className="mb-3 flex-row flex-wrap gap-2">
      {options.map(([optionValue, label]) => (
        <View key={optionValue} className="min-w-[30%] flex-1">
          <ChoiceChip
            label={label}
            selected={value === optionValue}
            onPress={() => onChange(optionValue)}
          />
        </View>
      ))}
    </View>
  );
}

export default function DailyCheckInScreen() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const [mood, setMood] = useState<CheckInMood | "">("");
  const [energy, setEnergy] = useState<CheckInEnergy | "">("");
  const [sleep, setSleep] = useState<CheckInSleep | "">("");
  const [stress, setStress] = useState<CheckInStress | "">("");
  const [activities, setActivities] = useState<CheckInActivities | "">("");
  const [reflection, setReflection] = useState("");
  const [visibility, setVisibility] = useState<"private" | "shared">("private");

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
        setEnergy(checkIn.answers.energy ?? "");
        setSleep(checkIn.answers.sleep ?? "");
        setStress(checkIn.answers.stress ?? "");
        setActivities(checkIn.answers.activities ?? "");
      }
      if (checkIn.reflection?.text) setReflection(checkIn.reflection.text);
      if (checkIn.reflection?.visibility)
        setVisibility(checkIn.reflection.visibility);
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

  const complete = Boolean(mood && energy && sleep && stress && activities);

  const handleSubmit = async () => {
    if (!complete || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const response = await submitCheckIn({
        answers: {
          mood,
          energy,
          sleep,
          stress,
          activities,
        } as CheckInAnswers,
        reflection: reflection.trim()
          ? { text: reflection.trim(), visibility }
          : undefined,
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

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="DAILY CHECK-IN"
        title={
          alreadySubmitted ? "Update today's check-in" : "How are you today?"
        }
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

      <SectionTitle title="Energy" />

      <ChoiceRow options={ENERGY_OPTIONS} value={energy} onChange={setEnergy} />

      <SectionTitle title="Sleep" />
      <ChoiceRow options={SLEEP_OPTIONS} value={sleep} onChange={setSleep} />

      <SectionTitle title="Stress" />
      <ChoiceRow options={STRESS_OPTIONS} value={stress} onChange={setStress} />

      <SectionTitle title="Daily activities" />
      <ChoiceRow
        options={ACTIVITY_OPTIONS}
        value={activities}
        onChange={setActivities}
      />

      <SectionTitle title="Optional reflection" />
      <Card>
        <TextInput
          multiline
          maxLength={240}
          value={reflection}
          onChangeText={setReflection}
          placeholder="Write a short note about your day..."
          placeholderTextColor="#7A8190"
          className="min-h-24 text-base leading-6 text-brand-text"
          textAlignVertical="top"
        />
        <Text className="mt-2 text-right text-xs text-[#687572]">
          {reflection.length}/240
        </Text>
      </Card>

      {reflection.trim() ? (
        <>
          <SectionTitle title="Who can see this note?" />
          <View className="mb-2 flex-row gap-2">
            <View className="flex-1">
              <ChoiceChip
                label="Only me"
                selected={visibility === "private"}
                onPress={() => setVisibility("private")}
              />
            </View>
            <View className="flex-1">
              <ChoiceChip
                label="Share it"
                selected={visibility === "shared"}
                onPress={() => setVisibility("shared")}
              />
            </View>
          </View>
          <Text className="mb-4 text-sm leading-5 text-[#687572]">
            {visibility === "private"
              ? "Your note stays private. Nobody else can read it."
              : "Your note will be shared with the people who support you."}
          </Text>
        </>
      ) : null}

      {submitError ? (
        <View className="mb-3 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
          <Text className="text-base font-semibold text-brand-error">
            {submitError}
          </Text>
        </View>
      ) : null}

      {!complete ? (
        <Text className="mb-2 text-center text-sm font-semibold text-[#687572]">
          Answer the five check-in questions to continue.
        </Text>
      ) : null}

      <LargeActionButton
        label={
          isSubmitting
            ? "Saving…"
            : alreadySubmitted
              ? "Update check-in"
              : "Finish check-in"
        }
        icon="checkmark-circle"
        disabled={!complete || isSubmitting}
        onPress={handleSubmit}
      />
    </Screen>
  );
}
