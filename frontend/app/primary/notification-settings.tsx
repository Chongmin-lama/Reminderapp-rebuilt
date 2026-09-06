import { AppIcon } from "@/components/app-icon";
import { TimeWheelField } from "@/components/time-wheel-field";
import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import { updateCurrentUser } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

type NotificationChannel = "push" | "email" | "both";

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
          <Text className="mt-1 text-sm leading-5 text-[#687572]">{subtitle}</Text>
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
  const { user, refresh } = useAuth();
  const prefs = user?.notificationPreferences;

  const [missedTasks, setMissedTasks] = useState(prefs?.missedImportantTasks ?? true);
  const [incompleteTasks, setIncompleteTasks] = useState(prefs?.incompleteTasks ?? true);
  const [missedCheckIns, setMissedCheckIns] = useState(prefs?.missedCheckIns ?? true);
  const [patterns, setPatterns] = useState(prefs?.patternAlerts ?? false);
  const [channel, setChannel] = useState<NotificationChannel>(
    (prefs?.channel as NotificationChannel) ?? "both",
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Stay in sync if the user object refreshes.
  useEffect(() => {
    if (prefs) {
      setMissedTasks(prefs.missedImportantTasks ?? true);
      setIncompleteTasks(prefs.incompleteTasks ?? true);
      setMissedCheckIns(prefs.missedCheckIns ?? true);
      setPatterns(prefs.patternAlerts ?? false);
      setChannel((prefs.channel as NotificationChannel) ?? "both");
    }
  }, [prefs]);

  const markChanged = (update: () => void) => {
    update();
    setSaved(false);
  };

  const saveSettings = async () => {
    setSaving(true);
    setSaved(false);
    setErrorMessage("");
    try {
      await updateCurrentUser({
        notificationPreferences: {
          missedImportantTasks: missedTasks,
          incompleteTasks,
          missedCheckIns,
          patternAlerts: patterns,
          channel,
        },
      });
      await refresh();
      setSaved(true);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Could not save settings.",
      );
    } finally {
      setSaving(false);
    }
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
          <AppIcon name="checkmark-circle" size={24} color={primaryColors.success} />
          <Text className="flex-1 font-bold text-brand-text">
            Notification preferences saved.
          </Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          className="mb-3 rounded-2xl border border-brand-error/30 bg-red-50 p-4"
        >
          <Text className="font-bold text-brand-error">{errorMessage}</Text>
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
        subtitle="Alert me if the daily check-in is not submitted"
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
          {(["push", "email", "both"] as NotificationChannel[]).map((option) => {
            const selected = channel === option;
            const label = { push: "Push", email: "Email", both: "Both" }[option];
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => markChanged(() => setChannel(option))}
                className={`min-h-12 flex-1 items-center justify-center rounded-2xl border px-2 ${
                  selected ? "border-brand-navy bg-brand-aqua" : "border-black bg-white"
                }`}
              >
                <Text className="font-semibold text-brand-text">{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </PrimaryCard>

      <PrimaryButton
        label={saving ? "Saving…" : "Save notification settings"}
        icon="checkmark"
        onPress={saveSettings}
        busy={saving}
        disabled={saving}
      />
    </PrimaryScreen>
  );
}
