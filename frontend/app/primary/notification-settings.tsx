import { AppIcon } from "@/components/app-icon";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

type NotificationChannel = "Push" | "Email" | "Both";

function ToggleSetting({
  icon,
  title,
  subtitle,
  value,
  onChange,
}: {
  icon: PrimaryIconName;
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <PrimaryCard>
      <View className="flex-row items-center gap-3">
        <PrimaryIcon name={icon} />
        <View className="flex-1 pr-1">
          <Text className="text-base font-semibold text-brand-text">{title}</Text>
          <Text className="mt-1 text-sm leading-5 text-[#687572]">
            {subtitle}
          </Text>
        </View>
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={onChange}
          trackColor={{ false: "#A7ACB8", true: primaryColors.aqua }}
          thumbColor={value ? primaryColors.navy : primaryColors.white}
        />
      </View>
    </PrimaryCard>
  );
}

export default function NotificationSettingsScreen() {
  const [missedTasks, setMissedTasks] = useState(true);
  const [incompleteTasks, setIncompleteTasks] = useState(true);
  const [missedCheckIns, setMissedCheckIns] = useState(true);
  const [patterns, setPatterns] = useState(false);
  const [dailySummary, setDailySummary] = useState(true);
  const [quietHours, setQuietHours] = useState(true);
  const [channel, setChannel] = useState<NotificationChannel>("Push");
  const [summaryTime, setSummaryTime] = useState("8:00 PM");
  const [saved, setSaved] = useState(false);

  const markChanged = (update: () => void) => {
    update();
    setSaved(false);
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="ALERT PREFERENCES"
        title="Notifications"
        subtitle="Choose which care updates should get your attention."
      />

      {saved ? (
        <View
          accessibilityRole="alert"
          className="mb-3 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-green-100 p-4"
        >
          <AppIcon
            name="checkmark-circle"
            size={24}
            color={primaryColors.success}
          />
          <Text className="flex-1 font-bold text-brand-text">
            Notification preferences saved.
          </Text>
        </View>
      ) : null}

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="notifications-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Important alerts stay easy to spot
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              Private check-in details are never shown in notification previews.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Care alerts
      </Text>
      <ToggleSetting
        icon="alert-circle-outline"
        title="Missed important tasks"
        subtitle="Alert me when a high-priority task is missed"
        value={missedTasks}
        onChange={(value) => markChanged(() => setMissedTasks(value))}
      />
      <ToggleSetting
        icon="time-outline"
        title="Tasks still incomplete"
        subtitle="Alert me when a task remains unfinished after its due time"
        value={incompleteTasks}
        onChange={(value) => markChanged(() => setIncompleteTasks(value))}
      />
      <ToggleSetting
        icon="happy-outline"
        title="Missed daily check-in"
        subtitle="Alert me if the daily check-in is not submitted by 8:30 PM"
        value={missedCheckIns}
        onChange={(value) => markChanged(() => setMissedCheckIns(value))}
      />
      <ToggleSetting
        icon="analytics-outline"
        title="Routine patterns"
        subtitle="Send a gentle alert when several tasks or check-ins are missed"
        value={patterns}
        onChange={(value) => markChanged(() => setPatterns(value))}
      />

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Delivery
      </Text>
      <PrimaryCard>
        <Text className="text-base font-semibold text-brand-text">Alert channel</Text>
        <Text className="mt-1 text-sm leading-5 text-[#687572]">
          Choose where care alerts should arrive.
        </Text>
        <View className="mt-4 flex-row gap-2">
          {(["Push", "Email", "Both"] as NotificationChannel[]).map(
            (option) => {
              const selected = channel === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => markChanged(() => setChannel(option))}
                  className={`min-h-12 flex-1 items-center justify-center rounded-2xl border px-2 ${
                    selected
                      ? "border-brand-navy bg-brand-aqua"
                      : "border-black bg-white"
                  }`}
                >
                  <Text className="font-semibold text-brand-text">{option}</Text>
                </Pressable>
              );
            },
          )}
        </View>
      </PrimaryCard>

      <ToggleSetting
        icon="moon-outline"
        title="Quiet hours"
        subtitle="Silence non-urgent updates from 10:00 PM to 7:00 AM"
        value={quietHours}
        onChange={(value) => markChanged(() => setQuietHours(value))}
      />
      <ToggleSetting
        icon="calendar-outline"
        title="Daily summary"
        subtitle="Receive one summary of completed, pending and missed tasks"
        value={dailySummary}
        onChange={(value) => markChanged(() => setDailySummary(value))}
      />

      {dailySummary ? (
        <PrimaryCard>
          <Text className="text-base font-semibold text-brand-text">
            Daily summary time
          </Text>
          <View className="mt-3 flex-row gap-2">
            {["6:00 PM", "8:00 PM", "9:00 PM"].map((time) => {
              const selected = summaryTime === time;
              return (
                <Pressable
                  key={time}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => markChanged(() => setSummaryTime(time))}
                  className={`min-h-12 flex-1 items-center justify-center rounded-2xl border px-1 ${
                    selected
                      ? "border-brand-navy bg-brand-aqua"
                      : "border-black bg-white"
                  }`}
                >
                  <Text className="text-sm font-semibold text-brand-text">
                    {time}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </PrimaryCard>
      ) : null}

      <PrimaryButton
        label="Save notification settings"
        icon="checkmark"
        onPress={() => setSaved(true)}
      />
    </PrimaryScreen>
  );
}
