import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LargeActionButton } from "@/components/secondary-ui";
import { AppIcon } from "@/components/app-icon";
import { listConnections } from "@/services/api/care-connections";
import { useAuth } from "@/services/auth/auth-context";

function firstWord(value?: string) {
  if (!value) return "";
  return value.trim().split(/\s+/)[0];
}

export default function TaskCompleteSuccessScreen() {
  const { title = "" } = useLocalSearchParams<{ title?: string }>();
  const { user } = useAuth();
  const [caregiverName, setCaregiverName] = useState("");

  useEffect(() => {
    let active = true;
    listConnections()
      .then((response) => {
        if (!active) return;
        const connection = response.data.connections.find(
          (item) => item.status === "active",
        );
        setCaregiverName(connection?.counterpart?.fullName || "");
      })
      .catch(() => {
        // The message below falls back to a neutral line if this fails.
      });
    return () => {
      active = false;
    };
  }, []);

  const receiver = firstWord(user?.profile?.fullName);
  const caregiver = firstWord(caregiverName);
  const greeting = receiver ? `Nice work, ${receiver}.` : "Nice work!";

  return (
    <SafeAreaView
      className="flex-1 bg-white px-6"
      edges={["top", "bottom", "left", "right"]}
    >
      <View className="flex-1 items-center justify-center">
        <View className="h-32 w-32 items-center justify-center rounded-full border-2 border-slate-200 bg-brand-success">
          <AppIcon name="checkmark" size={64} color="#FFFFFF" />
        </View>
        <Text className="mt-7 text-center text-3xl font-semibold text-brand-text">
          Task completed!
        </Text>
        <Text className="mt-3 text-center text-base leading-6 text-[#687572]">
          {greeting}
          {caregiver
            ? ` ${caregiver} can now see that you finished${title ? ` “${title}”` : " this task"}.`
            : ` Your care team can now see that you finished${title ? ` “${title}”` : " this task"}.`}
        </Text>
      </View>
      <View className="mb-6 gap-3">
        <LargeActionButton
          label="See my tasks"
          icon="checkbox"
          onPress={() => router.replace("/secondary/tasks" as never)}
        />
        <LargeActionButton
          label="Back to home"
          variant="secondary"
          onPress={() => router.replace("/secondary" as never)}
        />
      </View>
    </SafeAreaView>
  );
}