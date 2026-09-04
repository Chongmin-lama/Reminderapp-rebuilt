import { router } from "expo-router";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LargeActionButton } from "@/components/secondary-ui";
import { listCheckIns } from "@/services/api/check-ins";
import type { CheckInMood } from "@/types/api";

const MOOD_DISPLAY: Record<CheckInMood, { emoji: string; label: string }> = {
  very_good: { emoji: "😄", label: "very good" },
  good: { emoji: "🙂", label: "good" },
  okay: { emoji: "😐", label: "okay" },
  low: { emoji: "🙁", label: "low" },
  very_low: { emoji: "😞", label: "very low" },
};

function getStreak(localDates: string[]) {
  const dates = new Set(localDates);
  let streak = 0;
  const cursor = new Date(`${localDates[0]}T00:00:00`);

  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export default function CheckInSuccessScreen() {
  const { mood, localDate, edited } = useLocalSearchParams<{
    mood?: CheckInMood;
    localDate?: string;
    edited?: string;
  }>();
  const [streak, setStreak] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    listCheckIns({ limit: 100 })
      .then(({ data }) => {
        if (!active) return;
        const submittedDates = data.checkIns
          .filter((checkIn) => checkIn.state === "submitted")
          .map((checkIn) => checkIn.localDate);
        setStreak(getStreak(submittedDates));
      })
      .catch(() => {
        if (active) setStreak(null);
      });

    return () => {
      active = false;
    };
  }, []);

  const moodDisplay =
    mood && MOOD_DISPLAY[mood] ? MOOD_DISPLAY[mood] : MOOD_DISPLAY.okay;
  const dateLabel = localDate
    ? new Date(`${localDate}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "today";

  return (
    <SafeAreaView
      className="flex-1 bg-white px-6"
      edges={["top", "bottom", "left", "right"]}
    >
      <View className="flex-1 items-center justify-center">
        <View className="h-32 w-32 items-center justify-center rounded-full border-2 border-slate-200 bg-brand-aqua">
          <Text className="text-6xl">{moodDisplay.emoji}</Text>
        </View>
        <Text className="mt-7 text-center text-3xl font-semibold text-brand-text">
          {edited === "true" ? "Check-in updated" : "Check-in complete"}
        </Text>
        <Text className="mt-3 text-center text-base leading-6 text-[#687572]">
          You felt {moodDisplay.label} on {dateLabel}. Thank you for checking
          in.
        </Text>
        {streak === null ? (
          <ActivityIndicator className="mt-5" color="#293681" />
        ) : (
          <View className="mt-5 rounded-full bg-brand-warning px-5 py-2">
            <Text className="font-semibold text-brand-text">
              🔥 {streak} DAY{streak === 1 ? "" : "S"} STREAK
            </Text>
          </View>
        )}
      </View>
      <View className="mb-6">
        <LargeActionButton
          label="Return home"
          icon="home"
          onPress={() => router.replace("/secondary" as never)}
        />
      </View>
    </SafeAreaView>
  );
}
