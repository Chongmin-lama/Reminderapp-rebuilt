import { Text, View } from "react-native";

import { Card, IconBox, Screen, SectionTitle } from "@/components/app-ui";
import { LargeActionButton, SecondaryPageHeader, SettingRow } from "@/components/secondary-ui";

export default function SecondaryHelpScreen() {
  return (
    <Screen>
      <SecondaryPageHeader
        showBack
        eyebrow="HELP & SUPPORT"
        title="How can we help?"
        subtitle="Simple guides for using your reminders and check-ins."
      />

      <Card className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <IconBox name="person" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Your Care Taker is Maya</Text>
            <Text className="mt-1 text-sm text-[#4E5668]">Contact her if a task or reminder looks incorrect.</Text>
          </View>
        </View>
      </Card>

      <SectionTitle title="Common questions" />
      <SettingRow icon="checkbox" title="How do I complete a task?" subtitle="Open a task and tap Mark as completed" />
      <SettingRow icon="time" title="How do I snooze a reminder?" subtitle="Choose 5, 10, 15 or 30 minutes" />
      <SettingRow icon="happy" title="Who can see my check-in?" subtitle="You choose whether your reflection is shared" />
      <SettingRow icon="key" title="I forgot my password" subtitle="Ask your Care Taker to reset your Care Receiver password" />

      <View className="mt-2 gap-3">
        <LargeActionButton label="Contact support" icon="chatbubble-ellipses" />
        <LargeActionButton label="Privacy and terms" icon="shield-checkmark" variant="secondary" />
      </View>

      <Text className="mb-4 mt-5 text-center text-xs leading-5 text-[#687572]">
        This app supports daily routines. It does not provide medical advice or emergency services.
      </Text>
    </Screen>
  );
}
