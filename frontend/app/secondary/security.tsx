import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { Card, Screen } from "@/components/app-ui";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { ApiClientError } from "@/services/api/client";
import { updateCurrentUser } from "@/services/api/auth";
import {
  listMyDevices,
  revokeDevice,
  updateMySecurity,
} from "@/services/api/devices";
import { getInstallationId } from "@/services/device/use-device-registration";
import { useAuth } from "@/services/auth/auth-context";
import type { Device } from "@/types/api";

function SecurityToggle({
  icon,
  title,
  subtitle,
  value,
  onChange,
  disabled = false,
}: {
  icon: Parameters<typeof AppIcon>[0]["name"];
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Card>
      <View className="flex-row items-center gap-3">
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-aqua">
          <AppIcon name={icon} size={23} color="#123F4A" />
        </View>
        <View className="flex-1">
          <Text className="text-base font-semibold text-brand-text">
            {title}
          </Text>
          <Text className="mt-1 text-sm leading-5 text-[#687572]">
            {subtitle}
          </Text>
        </View>
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          trackColor={{ false: "#A7ACB8", true: "#95CCDD" }}
          thumbColor={value ? "#293681" : "#FFFFFF"}
        />
      </View>
    </Card>
  );
}

export default function SecondarySecurityScreen() {
  const { user, refresh } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentInstallationId, setCurrentInstallationId] = useState<
    string | null
  >(null);
  const [loginAlerts, setLoginAlerts] = useState(true);
  const [hidePreviews, setHidePreviews] = useState(true);
  const [appLock, setAppLock] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setLoginAlerts(user?.notificationPreferences?.newLoginAlerts ?? true);
    setHidePreviews(
      user?.notificationPreferences?.hidePrivateNotificationPreviews ?? false,
    );
  }, [
    user?.notificationPreferences?.newLoginAlerts,
    user?.notificationPreferences?.hidePrivateNotificationPreviews,
  ]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listMyDevices(), getInstallationId()])
      .then(([response, installationId]) => {
        if (cancelled) return;
        const activeDevices = response.data.devices.filter(
          (device) => device.status === "active",
        );
        setDevices(activeDevices);
        setCurrentInstallationId(installationId);
        const current = activeDevices.find(
          (device) => device.installationId === installationId,
        );
        setAppLock(Boolean(current?.security?.appLockEnabled));
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(
            caught instanceof ApiClientError
              ? caught.message
              : "Could not load your devices.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const savePrivacy = async () => {
    setIsSaving(true);
    setError("");
    setMessage("");
    try {
      await updateCurrentUser({
        notificationPreferences: {
          newLoginAlerts: loginAlerts,
          hidePrivateNotificationPreviews: hidePreviews,
        },
      });
      await refresh();
      setMessage("Your privacy settings were saved.");
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not save privacy settings.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const changeAppLock = async (value: boolean) => {
    setAppLock(value);
    setError("");
    try {
      await updateMySecurity({ appLockEnabled: value });
    } catch (caught) {
      setAppLock(!value);
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not update app lock.",
      );
    }
  };

  const removeDevice = (device: Device) => {
    Alert.alert(
      "Remove this device?",
      `${device.deviceName || "This device"} will be signed out and will need your password to reconnect.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await revokeDevice(device.id);
              setDevices((current) =>
                current.filter((item) => item.id !== device.id),
              );
              setMessage(`${device.deviceName || "Device"} was removed.`);
            } catch (caught) {
              setError(
                caught instanceof ApiClientError
                  ? caught.message
                  : "Could not remove this device.",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="ACCOUNT PROTECTION"
        title="Privacy and security"
        subtitle="Protect your account and control what appears on your device."
        showBack
      />

      {message ? (
        <Text className="mb-4 rounded-2xl bg-brand-success/10 p-4 font-semibold text-brand-success">
          {message}
        </Text>
      ) : null}
      {error ? (
        <Text className="mb-4 rounded-2xl bg-brand-error/10 p-4 font-semibold text-brand-error">
          {error}
        </Text>
      ) : null}

      <Card className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <AppIcon name="shield-checkmark-outline" size={30} color="#123F4A" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Your account is protected
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              {user?.access.passwordChangedAt
                ? `Password last changed ${new Date(user.access.passwordChangedAt).toLocaleDateString()}.`
                : "Choose a password only you know."}
            </Text>
          </View>
        </View>
      </Card>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Sign-in security
      </Text>
      <Pressable
        onPress={() => router.push("/secondary/change-password" as never)}
        className="active:opacity-75"
      >
        <Card>
          <View className="flex-row items-center gap-3">
            <AppIcon name="key-outline" size={25} color="#123F4A" />
            <View className="flex-1">
              <Text className="text-base font-semibold text-brand-text">
                Change password
              </Text>
              <Text className="mt-1 text-sm text-[#687572]">
                Choose a new password for your account.
              </Text>
            </View>
            <AppIcon name="chevron-forward" size={22} color="#123F4A" />
          </View>
        </Card>
      </Pressable>

      <SecurityToggle
        icon="warning-outline"
        title="New sign-in alerts"
        subtitle="Tell me when my account is used on a new device."
        value={loginAlerts}
        onChange={setLoginAlerts}
        disabled={isSaving}
      />
      <SecurityToggle
        icon="eye-off-outline"
        title="Hide private previews"
        subtitle="Do not show names or care details on the lock screen."
        value={hidePreviews}
        onChange={setHidePreviews}
        disabled={isSaving}
      />
      <SecurityToggle
        icon="lock-closed-outline"
        title="Lock when I leave the app"
        subtitle="Require your password when you return to the app."
        value={appLock}
        onChange={changeAppLock}
        disabled={isSaving}
      />

      <Pressable
        onPress={savePrivacy}
        disabled={isSaving}
        className="mb-5 min-h-14 items-center justify-center rounded-2xl bg-brand-navy active:opacity-75"
      >
        <Text className="text-base font-bold text-white">
          {isSaving ? "Saving…" : "Save privacy settings"}
        </Text>
      </Pressable>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Connected devices
      </Text>
      {devices.map((device) => {
        const isCurrent = device.installationId === currentInstallationId;
        const lastActiveAt = device.lastSeenAt || device.trustedAt;
        return (
          <Card key={device.id}>
            <View className="flex-row items-center gap-3">
              <AppIcon
                name="phone-portrait-outline"
                size={25}
                color="#123F4A"
              />
              <View className="flex-1">
                <Text className="font-semibold text-brand-text">
                  {device.deviceName || device.platform}
                  {isCurrent ? " · Current device" : ""}
                </Text>
                <Text className="mt-1 text-sm leading-5 text-[#687572]">
                  {device.osName || device.platform} {device.osVersion || ""} ·
                  Last active{" "}
                  {lastActiveAt
                    ? new Date(lastActiveAt).toLocaleString()
                    : "Unknown"}
                </Text>
              </View>
              {!isCurrent ? (
                <Pressable
                  onPress={() => removeDevice(device)}
                  className="h-12 w-12 items-center justify-center rounded-2xl bg-red-100"
                >
                  <AppIcon name="trash-outline" size={21} color="#D9534F" />
                </Pressable>
              ) : null}
            </View>
          </Card>
        );
      })}
      {!devices.length ? (
        <Card>
          <Text className="text-center font-semibold text-brand-text">
            No connected devices found.
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}
