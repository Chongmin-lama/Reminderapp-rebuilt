import { AppIcon } from "@/components/app-icon";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

function SecurityToggle({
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

export default function SecurityScreen() {
  const [loginAlerts, setLoginAlerts] = useState(true);
  const [hidePreviews, setHidePreviews] = useState(true);
  const [appLock, setAppLock] = useState(false);
  const [oldDeviceConnected, setOldDeviceConnected] = useState(true);
  const [saved, setSaved] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");

  const updatePreference = (update: () => void) => {
    update();
    setSaved(false);
  };

  const removeOldDevice = () => {
    Alert.alert(
      "Remove this device?",
      "Samsung Galaxy A32 will be signed out and will need your password to reconnect.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setOldDeviceConnected(false);
            setDeviceMessage("Samsung Galaxy A32 was removed from your account.");
          },
        },
      ],
    );
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="ACCOUNT PROTECTION"
        title="Privacy and security"
        subtitle="Protect your account and review where you are signed in."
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
            Privacy settings saved.
          </Text>
        </View>
      ) : null}

      {deviceMessage ? (
        <View
          accessibilityRole="alert"
          className="mb-3 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-green-100 p-4"
        >
          <AppIcon
            name="phone-portrait-outline"
            size={23}
            color={primaryColors.success}
          />
          <Text className="flex-1 font-bold text-brand-text">
            {deviceMessage}
          </Text>
        </View>
      ) : null}

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="shield-checkmark-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Your account is protected
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              Your password was last changed 42 days ago.
            </Text>
          </View>
          <View className="h-3 w-3 rounded-full bg-brand-success" />
        </View>
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Sign-in security
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change password"
        onPress={() => router.push("/primary/change-password" as never)}
        className="active:opacity-75"
      >
        <PrimaryCard>
          <View className="flex-row items-center gap-3">
            <PrimaryIcon name="key-outline" />
            <View className="flex-1">
              <Text className="text-base font-semibold text-brand-text">
                Change password
              </Text>
              <Text className="mt-1 text-sm leading-5 text-[#687572]">
                Choose a new password for your Care Taker account
              </Text>
            </View>
            <AppIcon
              name="chevron-forward"
              size={22}
              color={primaryColors.navy}
            />
          </View>
        </PrimaryCard>
      </Pressable>

      <SecurityToggle
        icon="warning-outline"
        title="New sign-in alerts"
        subtitle="Tell me when my account is used on a new device"
        value={loginAlerts}
        onChange={(value) => updatePreference(() => setLoginAlerts(value))}
      />
      <SecurityToggle
        icon="eye-off-outline"
        title="Hide private previews"
        subtitle="Do not show names or care details on the lock screen"
        value={hidePreviews}
        onChange={(value) => updatePreference(() => setHidePreviews(value))}
      />
      <SecurityToggle
        icon="lock-closed-outline"
        title="Lock when I leave the app"
        subtitle="Require your password when you return to the app"
        value={appLock}
        onChange={(value) => updatePreference(() => setAppLock(value))}
      />

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Connected devices
      </Text>
      <PrimaryCard>
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="phone-portrait-outline" className="bg-green-100" />
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="font-semibold text-brand-text">This phone</Text>
              <View className="rounded-full bg-brand-success px-2 py-1">
                <Text className="text-[10px] font-semibold text-white">CURRENT</Text>
              </View>
            </View>
            <Text className="mt-1 text-sm text-[#687572]">
              Android · Active now
            </Text>
          </View>
        </View>
      </PrimaryCard>

      {oldDeviceConnected ? (
        <PrimaryCard>
          <View className="flex-row items-center gap-3">
            <PrimaryIcon name="phone-portrait-outline" className="bg-white" />
            <View className="flex-1">
              <Text className="font-semibold text-brand-text">
                Samsung Galaxy A32
              </Text>
              <Text className="mt-1 text-sm text-[#687572]">
                Last active 18 days ago
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove Samsung Galaxy A32"
              onPress={removeOldDevice}
              className="min-h-12 min-w-12 items-center justify-center rounded-2xl border border-slate-200 bg-red-100 active:opacity-75"
            >
              <AppIcon
                name="trash-outline"
                size={21}
                color={primaryColors.error}
              />
            </Pressable>
          </View>
        </PrimaryCard>
      ) : (
        <PrimaryCard className="items-center py-5">
          <AppIcon
            name="checkmark-circle-outline"
            size={30}
            color={primaryColors.success}
          />
          <Text className="mt-2 text-center font-bold text-brand-text">
            No other devices are connected.
          </Text>
        </PrimaryCard>
      )}

      <PrimaryButton
        label="Save privacy settings"
        icon="checkmark"
        onPress={() => setSaved(true)}
      />
    </PrimaryScreen>
  );
}
