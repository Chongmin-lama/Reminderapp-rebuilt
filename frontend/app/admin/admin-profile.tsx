import { Alert, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { router } from "expo-router";

import {
  AdminButton,
  AdminCard,
  AdminHeader,
  AdminListRow,
  AdminPill,
  AdminScreen,
  AdminSectionTitle,
} from "@/components/admin/admin-ui";
import { useAuth } from "@/services/auth/auth-context";
import { listMyDevices } from "@/services/api/devices";
import { getInstallationId } from "@/services/device/use-device-registration";
import type { Device } from "@/types/api";

export default function AdminProfileScreen() {
  const { user, signOut } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentInstallationId, setCurrentInstallationId] = useState<
    string | null
  >(null);

  useEffect(() => {
    Promise.all([listMyDevices(), getInstallationId()])
      .then(([response, installationId]) => {
        setDevices(
          response.data.devices.filter((device) => device.status === "active"),
        );
        setCurrentInstallationId(installationId);
      })
      .catch(() => {
        setDevices([]);
      });
  }, []);

  const fullName = user?.profile.fullName || "System Administrator";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const currentDevice = devices.find(
    (device) => device.installationId === currentInstallationId,
  );

  // Clearing the session is what actually logs the admin out. Navigating away
  // while the token is still stored would let the route guard send them back.
  const handleLogout = async () => {
    await signOut();
    router.replace("/admin-login" as never);
  };

  return (
    <AdminScreen>
      <AdminHeader
        eyebrow="ADMIN ACCOUNT"
        title="My profile"
        subtitle="Review your administrator account and security."
        showBack
      />

      <AdminCard className="items-center bg-brand-aqua py-6">
        <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
          <Text className="text-3xl font-bold text-brand-navy">
            {initials || "A"}
          </Text>
        </View>
        <Text className="mt-3 text-2xl font-semibold text-brand-text">
          {fullName}
        </Text>
        <Text className="mt-1 text-sm font-semibold text-[#687572]">
          {user?.profile.emailNormalized ||
            user?.profile.phoneE164 ||
            "Admin account"}
        </Text>
        <View className="mt-3">
          <AdminPill label="ADMIN - ACTIVE" tone="success" />
        </View>
      </AdminCard>

      <AdminSectionTitle title="Account details" />
      <AdminCard>
        {[
          {
            label: "Role",
            value:
              user?.role === "admin"
                ? "System administrator"
                : user?.role || "Admin",
          },
          { label: "Timezone", value: user?.profile.timezone || "Not set" },
          {
            label: "Last login",
            value: user?.access.lastLoginAt
              ? new Date(user.access.lastLoginAt).toLocaleString()
              : "Not available",
          },
          {
            label: "Account created",
            value: user?.createdAt
              ? new Date(user.createdAt).toLocaleDateString()
              : "Not available",
          },
        ].map((item, index, values) => (
          <View key={item.label}>
            <View className="min-h-14 justify-center">
              <Text className="text-xs font-semibold uppercase tracking-[1px] text-[#687572]">
                {item.label}
              </Text>
              <Text className="mt-1 text-base font-semibold text-brand-text">
                {item.value}
              </Text>
            </View>
            {index < values.length - 1 ? (
              <View className="h-px bg-slate-200" />
            ) : null}
          </View>
        ))}
      </AdminCard>

      <AdminSectionTitle title="Security" />
      <AdminListRow
        icon="lock-closed-outline"
        title="Change password"
        subtitle="Update the password used for admin access"
        onPress={() => router.push("/admin/change-password" as never)}
      />
      <AdminListRow
        icon="shield-checkmark-outline"
        tone="success"
        title="Two-factor authentication"
        subtitle="Optional extra verification is ready to configure"
        detail="Not enabled"
        onPress={() =>
          Alert.alert(
            "Not available yet",
            "Two-factor authentication is not implemented in this build.",
          )
        }
      />
      <AdminListRow
        icon="phone-portrait-outline"
        title="Signed-in device"
        subtitle={
          currentDevice?.deviceName ||
          currentDevice?.modelName ||
          "No current device registered"
        }
        detail={`${devices.length} active session${devices.length === 1 ? "" : "s"}`}
        onPress={() =>
          Alert.alert(
            "Signed-in devices",
            devices.length
              ? devices
                  .map((device) => device.deviceName || device.platform)
                  .join("\n")
              : "No active devices found.",
          )
        }
      />

      <View className="mt-2 gap-3">
        <AdminButton
          label="Log out"
          icon="log-out-outline"
          variant="secondary"
          onPress={handleLogout}
        />
      </View>
      <Text className="mt-4 text-center text-sm leading-5 text-[#687572]">
        Administrative actions are recorded in the system audit log.
      </Text>
    </AdminScreen>
  );
}
