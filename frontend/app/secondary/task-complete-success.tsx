import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LargeActionButton } from "@/components/secondary-ui";
import { AppIcon } from "@/components/app-icon";

export default function TaskCompleteSuccessScreen() {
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
          Nice work, Ram. Maya can now see that you finished this task.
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
