import { AppIcon } from "@/components/app-icon";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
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
          trackColor={{ false: "#A7ACB8", true: primaryColors.aqua }}
          thumbColor={value ? primaryColors.navy : primaryColors.white}
        />
      </View>
    </PrimaryCard>
  );
}

export default function SecurityScreen() {
  const { user, refresh } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentInstallationId, setCurrentInstallationId] = useState<
    string | null
  >(null);
  const [loginAlerts, setLoginAlerts] = useState(
    user?.notificationPreferences?.newLoginAlerts ?? true,
  );
  const [hidePreviews, setHidePreviews] = useState(
    user?.notificationPreferences?.hidePrivateNotificationPreviews ?? false,
  );
  const [appLock, setAppLock] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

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
    (async () => {
      try {
        const [response, installationId] = await Promise.all([
          listMyDevices(),
          getInstallationId(),
        ]);
        if (!cancelled) {
          const activeDevices = response.data.devices.filter(
            (device) => device.status === "active",
          );
          setDevices(activeDevices);
          setCurrentInstallationId(installationId);
          const currentDevice = activeDevices.find(
            (device) => device.installationId === installationId,
          );
          setAppLock(Boolean(currentDevice?.security?.appLockEnabled));
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof ApiClientError
              ? error.message
              : "Could not load connected devices.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updatePreference = (update: () => void) => {
    update();
    setSaved(false);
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
              setDeviceMessage(
                `${device.deviceName || "Device"} was removed from your account.`,
              );
            } catch (error) {
              setErrorMessage(
                error instanceof ApiClientError
                  ? error.message
                  : "Could not remove this device.",
              );
            }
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
          <PrimaryIcon name="shield-checkmark-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Your account is protected
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              {user?.access.passwordChangedAt
                ? `Password last changed ${new Date(user.access.passwordChangedAt).toLocaleDateString()}.`
                : "Your password has not been changed yet."}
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
        onChange={async (value) => {
          setAppLock(value);
          setErrorMessage("");
          try {
            await updateMySecurity({ appLockEnabled: value });
          } catch (error) {
            setAppLock(!value);
            setErrorMessage(
              error instanceof ApiClientError
                ? error.message
                : "Could not update app lock.",
            );
          }
        }}
      />

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Connected devices
      </Text>
      {devices.map((device) => {
        const isCurrent = device.installationId === currentInstallationId;
        const lastActiveAt = device.lastSeenAt || device.trustedAt;
        return (
          <PrimaryCard key={device.id}>
            <View className="flex-row items-center gap-3">
              <PrimaryIcon
                name="phone-portrait-outline"
                className={isCurrent ? "bg-green-100" : "bg-white"}
              />
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="font-semibold text-brand-text">
                    {device.deviceName || device.platform}
                  </Text>
                  {isCurrent ? (
                    <View className="rounded-full bg-brand-success px-2 py-1">
                      <Text className="text-[10px] font-semibold text-white">
                        CURRENT
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text className="mt-1 text-sm text-[#687572]">
                  {device.osName || device.platform} {device.osVersion || ""} ·{" "}
                  {device.modelName || device.deviceName || "Unknown device"} ·{" "}
                  {device.timezone || "Timezone unavailable"} · Last active{" "}
                  {lastActiveAt
                    ? new Date(lastActiveAt).toLocaleString()
                    : "Unknown"}
                </Text>
              </View>
              {!isCurrent ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${device.deviceName || device.platform}`}
                  onPress={() => removeDevice(device)}
                  className="min-h-12 min-w-12 items-center justify-center rounded-2xl border border-slate-200 bg-red-100 active:opacity-75"
                >
                  <AppIcon
                    name="trash-outline"
                    size={21}
                    color={primaryColors.error}
                  />
                </Pressable>
              ) : null}
            </View>
          </PrimaryCard>
        );
      })}

      {devices.length === 0 ? (
        <PrimaryCard className="items-center py-5">
          <AppIcon
            name="checkmark-circle-outline"
            size={30}
            color={primaryColors.success}
          />
          <Text className="mt-2 text-center font-bold text-brand-text">
            No connected devices found.
          </Text>
        </PrimaryCard>
      ) : null}

      <PrimaryButton
        label="Save privacy settings"
        icon="checkmark"
        onPress={async () => {
          try {
            await updateCurrentUser({
              notificationPreferences: {
                newLoginAlerts: loginAlerts,
                hidePrivateNotificationPreviews: hidePreviews,
              },
            });
            await refresh();
            setSaved(true);
          } catch (error) {
            setErrorMessage(
              error instanceof ApiClientError
                ? error.message
                : "Could not save privacy settings.",
            );
          }
        }}
      />
    </PrimaryScreen>
  );
}
