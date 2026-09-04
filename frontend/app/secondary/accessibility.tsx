import { useCallback } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { LoadingState } from "@/components/data-states";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import type { AccessibilitySettings, ReminderVolume } from "@/types/api";

/**
 * Accessibility settings.
 *
 * This screen previously held four switches in local state that changed
 * nothing. Every control here now writes to the server and takes effect
 * immediately — this screen is itself rendered with the settings it is
 * editing, so turning on large text visibly enlarges the screen you are
 * looking at. That immediate feedback is the point: a setting whose effect is
 * invisible cannot be understood by the person choosing it.
 */

const VOLUMES: [ReminderVolume, string][] = [
  ["muted", "Silent"],
  ["low", "Quiet"],
  ["medium", "Normal"],
  ["loud", "Loud"],
];

const SWITCHES: [
  keyof AccessibilitySettings,
  string,
  string,
  Parameters<typeof AppIcon>[0]["name"],
][] = [
  [
    "reminderVibration",
    "Vibrate for reminders",
    "Feel a buzz when a reminder arrives.",
    "phone-portrait",
  ],
  [
    "voiceReminders",
    "Play voice messages",
    "Play recorded messages from your family.",
    "volume-high",
  ],
];

export default function SecondaryAccessibilityScreen() {
  const { settings, theme, isLoading, isSaving, error, update } =
    useAccessibility();
  const type = useScaledType();

  const toggle = useCallback(
    (key: keyof AccessibilitySettings) => {
      update({ [key]: !settings[key] } as Partial<AccessibilitySettings>);
    },
    [settings, update],
  );

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: theme.colours.background }}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <SecondaryPageHeader
          eyebrow="SETTINGS"
          title="Make it easier to use"
          subtitle="Change these to suit you. You can change them back at any time."
          showBack
        />

        {isLoading ? (
          <LoadingState message="Loading your settings…" size="large" />
        ) : (
          <>
            {error ? (
              <View
                className="mb-4 rounded-2xl p-4"
                style={{
                  backgroundColor: `${theme.colours.danger}1A`,
                  borderColor: theme.colours.danger,
                  borderWidth: 1,
                }}
              >
                <Text
                  className="font-semibold"
                  style={{ ...type(15), color: theme.colours.danger }}
                >
                  {error}
                </Text>
              </View>
            ) : null}

            {SWITCHES.map(([key, label, description, icon]) => (
              <Pressable
                key={key}
                accessibilityRole="switch"
                accessibilityLabel={label}
                accessibilityHint={description}
                accessibilityState={{ checked: Boolean(settings[key]) }}
                onPress={() => toggle(key)}
                disabled={isSaving}
                className="mb-3 flex-row items-center gap-4 rounded-2xl p-5 active:opacity-80"
                style={{
                  backgroundColor: theme.colours.surface,
                  borderColor: theme.colours.border,
                  borderWidth: 2,
                  minHeight: theme.minTouchTarget,
                }}
              >
                <View
                  className="items-center justify-center rounded-2xl"
                  style={{
                    width: Math.round(48 * theme.scale),
                    height: Math.round(48 * theme.scale),
                    backgroundColor: settings[key]
                      ? theme.colours.accent
                      : `${theme.colours.accent}1A`,
                  }}
                >
                  <AppIcon
                    name={icon}
                    size={Math.round(24 * theme.scale)}
                    color={
                      settings[key]
                        ? theme.colours.onAccent
                        : theme.colours.accent
                    }
                  />
                </View>

                <View className="flex-1">
                  <Text
                    className="font-bold"
                    style={{ ...type(18), color: theme.colours.text }}
                  >
                    {label}
                  </Text>
                  <Text
                    className="mt-1"
                    style={{ ...type(14), color: theme.colours.mutedText }}
                  >
                    {description}
                  </Text>
                </View>

                <Switch
                  value={Boolean(settings[key])}
                  onValueChange={() => toggle(key)}
                  disabled={isSaving}
                  trackColor={{ true: theme.colours.accent, false: "#CBD5D8" }}
                  thumbColor={theme.colours.surface}
                />
              </Pressable>
            ))}

            <Text
              className="mb-3 mt-4 font-bold"
              style={{ ...type(18), color: theme.colours.text }}
            >
              How loud should reminders be?
            </Text>

            <View className="flex-row flex-wrap gap-2">
              {VOLUMES.map(([value, label]) => {
                const selected = settings.reminderVolume === value;

                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    onPress={() => update({ reminderVolume: value })}
                    disabled={isSaving}
                    className="flex-1 items-center justify-center rounded-xl px-3 py-3 active:opacity-75"
                    style={{
                      minWidth: "22%",
                      minHeight: theme.minTouchTarget,
                      backgroundColor: selected
                        ? theme.colours.accent
                        : theme.colours.surface,
                      borderColor: selected
                        ? theme.colours.accent
                        : theme.colours.border,
                      borderWidth: 2,
                    }}
                  >
                    <Text
                      className="text-center font-semibold"
                      style={{
                        ...type(14),
                        color: selected
                          ? theme.colours.onAccent
                          : theme.colours.text,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              className="mt-6 rounded-2xl p-4"
              style={{ backgroundColor: `${theme.colours.accent}14` }}
            >
              <Text style={{ ...type(14), color: theme.colours.text }}>
                These settings are saved to your account, so they stay the same
                if you get a new phone.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
