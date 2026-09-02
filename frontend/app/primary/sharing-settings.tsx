import { AppIcon } from "@/components/app-icon";
import { useState } from "react";
import { Switch, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

function SharingRow({ icon, title, subtitle, value, onValueChange }: {
  icon: "checkbox-outline" | "image-outline" | "happy-outline" | "alert-circle-outline";
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <PrimaryCard>
      <View className="flex-row items-center gap-3">
        <PrimaryIcon name={icon} />
        <View className="flex-1">
          <Text className="text-base font-semibold text-brand-text">{title}</Text>
          <Text className="mt-1 text-sm leading-5 text-[#687572]">{subtitle}</Text>
        </View>
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: "#A7ACB8", true: primaryColors.aqua }}
          thumbColor={value ? primaryColors.navy : primaryColors.white}
        />
      </View>
    </PrimaryCard>
  );
}

export default function SharingSettingsScreen() {
  const [taskStatus, setTaskStatus] = useState(true);
  const [completionImages, setCompletionImages] = useState(true);
  const [checkInSummary, setCheckInSummary] = useState(true);
  const [missedAlerts, setMissedAlerts] = useState(true);
  const [saved, setSaved] = useState(false);

  const change = (setter: (value: boolean) => void) => (value: boolean) => {
    setter(value);
    setSaved(false);
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="PRIVACY"
        title="Privacy and sharing"
        subtitle="Review the information shared through your care connection with Ram."
      />

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-start gap-3">
          <AppIcon name="shield-checkmark" size={30} color={primaryColors.navy} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Only share what supports the routine</Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              These settings apply only to Maya and Ram&apos;s care connection.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <SharingRow
        icon="checkbox-outline"
        title="Task progress"
        subtitle="Completed, pending, missed, and completion times"
        value={taskStatus}
        onValueChange={change(setTaskStatus)}
      />
      <SharingRow
        icon="image-outline"
        title="Completion images"
        subtitle="Images Ram adds when completing a task"
        value={completionImages}
        onValueChange={change(setCompletionImages)}
      />
      <SharingRow
        icon="happy-outline"
        title="Check-in summary"
        subtitle="Mood, energy, sleep, stress, and activity answers"
        value={checkInSummary}
        onValueChange={change(setCheckInSummary)}
      />
      <SharingRow
        icon="alert-circle-outline"
        title="Missed check-in alerts"
        subtitle="Notify Maya when Ram does not check in on time"
        value={missedAlerts}
        onValueChange={change(setMissedAlerts)}
      />

      <PrimaryCard className="bg-blue-50">
        <View className="flex-row items-start gap-3">
          <AppIcon name="lock-closed" size={25} color={primaryColors.blue} />
          <View className="flex-1">
            <Text className="font-semibold text-brand-text">Private reflections stay private</Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              Ram controls each reflection&apos;s visibility. A Care Taker cannot override a private choice.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      {saved ? (
        <PrimaryCard className="bg-green-50">
          <Text className="text-sm font-bold text-brand-success">Sharing settings saved for this prototype.</Text>
        </PrimaryCard>
      ) : null}

      <PrimaryButton label="Save sharing settings" icon="checkmark-circle-outline" onPress={() => setSaved(true)} />
    </PrimaryScreen>
  );
}
