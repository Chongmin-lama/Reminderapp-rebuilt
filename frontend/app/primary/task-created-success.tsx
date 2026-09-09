import { AppIcon } from "@/components/app-icon";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton, primaryColors } from "@/components/primary/primary-ui";

function firstWord(value?: string) {
  if (!value) return "";
  return value.trim().split(/\s+/)[0];
}

function formatStartTime(value?: string) {
  if (!value) return "";
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const minutes = match[2];
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${minutes} ${period}`;
}

export default function PrimaryTaskCreatedSuccessScreen() {
  const { id = "new-task", title = "New task", mode, receiverName, startTime } =
    useLocalSearchParams<{
      id?: string;
      title?: string;
      mode?: string;
      receiverName?: string;
      startTime?: string;
    }>();
  const wasUpdated = mode === "updated";
  const name = firstWord(receiverName);
  const shownName = name || "they";

  return (
    <SafeAreaView className="flex-1 bg-white px-6" edges={["top", "bottom", "left", "right"]}>
      <View className="flex-1 items-center justify-center">
        <View className="h-32 w-32 items-center justify-center rounded-full border-2 border-slate-200 bg-brand-success">
          <AppIcon name="checkmark" size={70} color={primaryColors.white} />
        </View>
        <Text className="mt-7 text-center text-3xl font-semibold text-brand-text">
          Task {wasUpdated ? "updated" : "created"}!
        </Text>
        <Text className="mt-3 text-center text-base leading-6 text-[#687572]">
          “{title}” is ready.
          {receiverName
            ? ` ${shownName} can see it in their task list and will receive the reminders you set.`
            : " Your care receiver can see it in their task list and will receive the reminders you set."}
        </Text>

        {startTime ? (
          <View className="mt-6 flex-row items-center gap-2 rounded-full bg-brand-aqua px-4 py-2">
            <AppIcon name="notifications" size={19} color={primaryColors.navy} />
            <Text className="font-semibold text-brand-navy">
              First reminder: {formatStartTime(startTime)}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="mb-4 gap-3">
        <PrimaryButton
          label="View task details"
          icon="document-text-outline"
          onPress={() =>
            router.replace(
              `/primary/task/${encodeURIComponent(id)}?title=${encodeURIComponent(title)}` as never,
            )
          }
        />
        <PrimaryButton
          label="Create another task"
          icon="add-circle-outline"
          variant="secondary"
          onPress={() => router.replace("/primary/create-task" as never)}
        />
        <PrimaryButton
          label="Back to all tasks"
          variant="secondary"
          onPress={() => router.replace("/primary/tasks" as never)}
        />
      </View>
    </SafeAreaView>
  );
}