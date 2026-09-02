import { AppIcon } from "@/components/app-icon";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton, primaryColors } from "@/components/primary/primary-ui";

export default function PrimaryTaskCreatedSuccessScreen() {
  const { id = "new-task", title = "New task", mode } = useLocalSearchParams<{
    id?: string;
    title?: string;
    mode?: string;
  }>();
  const wasUpdated = mode === "updated";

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
          “{title}” is ready. Ram can see it in his task list and will receive the reminders you set.
        </Text>

        <View className="mt-6 flex-row items-center gap-2 rounded-full bg-brand-aqua px-4 py-2">
          <AppIcon name="notifications" size={19} color={primaryColors.navy} />
          <Text className="font-semibold text-brand-navy">First reminder: 15 minutes before</Text>
        </View>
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
