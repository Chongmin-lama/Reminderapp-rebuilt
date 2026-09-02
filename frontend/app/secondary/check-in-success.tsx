import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LargeActionButton } from "@/components/secondary-ui";

export default function CheckInSuccessScreen() {
  return (
    <SafeAreaView className="flex-1 bg-white px-6" edges={["top", "bottom", "left", "right"]}>
      <View className="flex-1 items-center justify-center">
        <View className="h-32 w-32 items-center justify-center rounded-full border-2 border-slate-200 bg-brand-aqua">
          <Text className="text-6xl">🙂</Text>
        </View>
        <Text className="mt-7 text-center text-3xl font-semibold text-brand-text">Check-in complete</Text>
        <Text className="mt-3 text-center text-base leading-6 text-[#687572]">
          Thank you for checking in. You have a 5-day streak!
        </Text>
        <View className="mt-5 rounded-full bg-brand-warning px-5 py-2">
          <Text className="font-semibold text-brand-text">🔥 5 DAY STREAK</Text>
        </View>
      </View>
      <View className="mb-6">
        <LargeActionButton label="Return home" icon="home" onPress={() => router.replace("/secondary" as never)} />
      </View>
    </SafeAreaView>
  );
}
