import { Text, View } from "react-native";

import { Card, IconBox, Screen, SectionTitle, palette } from "@/components/app-ui";
import { SecondaryPageHeader } from "@/components/secondary-ui";

const week = [70, 90, 55, 80, 100, 75, 40];

export default function SecondaryProgressScreen() {
  return (
    <Screen>
      <SecondaryPageHeader
        showBack
        eyebrow="WEEKLY PROGRESS"
        title="You are doing well"
        subtitle="A simple view of your tasks and check-ins this week."
      />

      <View className="flex-row gap-3">
        <Card className="flex-1 items-center px-2">
          <Text className="text-3xl font-semibold text-brand-success">76%</Text>
          <Text className="text-center text-xs font-bold text-[#687572]">Tasks completed</Text>
        </Card>
        <Card className="flex-1 items-center px-2">
          <Text className="text-3xl font-semibold text-brand-navy">5</Text>
          <Text className="text-center text-xs font-bold text-[#687572]">Check-in streak</Text>
        </Card>
        <Card className="flex-1 items-center px-2">
          <Text className="text-3xl font-semibold text-brand-blue">12</Text>
          <Text className="text-center text-xs font-bold text-[#687572]">Tasks done</Text>
        </Card>
      </View>

      <SectionTitle title="Task completion" />
      <Card>
        <View className="h-40 flex-row items-end justify-between gap-2">
          {week.map((height, index) => (
            <View key={index} className="flex-1 items-center gap-2">
              <View className="h-28 w-full justify-end overflow-hidden rounded-xl bg-brand-background">
                <View className="w-full rounded-xl bg-brand-blue" style={{ height: `${height}%` }} />
              </View>
              <Text className="text-xs font-bold text-[#687572]">{["M", "T", "W", "T", "F", "S", "S"][index]}</Text>
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle title="This week's check-ins" />
      <Card>
        <View className="flex-row items-center gap-3">
          <IconBox name="happy" tone="green" color={palette.success} />
          <View className="flex-1">
            <Text className="font-semibold text-brand-text">Mood was mostly good</Text>
            <Text className="mt-1 text-sm text-[#687572]">4 good days · 1 okay day</Text>
          </View>
        </View>
      </Card>
      <Card>
        <View className="flex-row items-center gap-3">
          <IconBox name="moon" />
          <View className="flex-1">
            <Text className="font-semibold text-brand-text">Sleep was mostly average</Text>
            <Text className="mt-1 text-sm text-[#687572]">This is only a pattern, not medical advice.</Text>
          </View>
        </View>
      </Card>
    </Screen>
  );
}
