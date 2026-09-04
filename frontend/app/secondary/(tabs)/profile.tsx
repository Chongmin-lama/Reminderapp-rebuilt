import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { Card, Screen } from "@/components/app-ui";
import { listConnections } from "@/services/api/care-connections";
import { listMyDevices } from "@/services/api/devices";
import { useAuth } from "@/services/auth/auth-context";
import {
  LargeActionButton,
  SecondaryPageHeader,
  SettingRow,
} from "@/components/secondary-ui";

export default function SecondaryProfileScreen() {
  const { user, signOut } = useAuth();
  const [caregiverName, setCaregiverName] = useState("Your care team");
  const [relationshipLabel, setRelationshipLabel] = useState("Care connection");
  const [hasTrustedDevice, setHasTrustedDevice] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([listConnections(), listMyDevices()])
      .then(([connectionsResponse, devicesResponse]) => {
        if (!active) return;
        const connection = connectionsResponse.data.connections.find(
          (item) => item.status === "active",
        );
        if (connection) {
          setCaregiverName(
            connection.counterpart?.fullName || "Your care team",
          );
          setRelationshipLabel(
            connection.relationshipLabel || "Care connection",
          );
        }
        setHasTrustedDevice(
          devicesResponse.data.devices.some(
            (device) => device.status === "active" && Boolean(device.trustedAt),
          ),
        );
      })
      .catch(() => {
        // The profile remains usable if connection or device data is offline.
      });

    return () => {
      active = false;
    };
  }, []);

  const fullName = user?.profile.fullName || "Your profile";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Clearing the session is what actually logs the user out. Navigating to the
  // login screen while the token is still stored would let the route guard see
  // a valid session and send them straight back in.
  const handleLogout = async () => {
    await signOut();
    router.replace("/login" as never);
  };

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="MY ACCOUNT"
        title="Profile"
        subtitle="Your preferences and support settings."
      />

      <Card className="items-center bg-brand-aqua py-6">
        <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
          <Text className="text-4xl font-semibold text-brand-navy">
            {initials || "?"}
          </Text>
        </View>
        <Text className="mt-3 text-2xl font-semibold text-brand-text">
          {fullName}
        </Text>
        <Text className="mt-1 text-sm font-semibold text-[#4E5668]">
          Connected to {caregiverName} · {relationshipLabel}
        </Text>
        <View
          className={`mt-3 rounded-full px-4 py-1.5 ${hasTrustedDevice ? "bg-brand-success" : "bg-slate-400"}`}
        >
          <Text className="text-xs font-semibold text-white">
            {hasTrustedDevice ? "TRUSTED DEVICE" : "DEVICE NOT TRUSTED"}
          </Text>
        </View>
      </Card>

      <SettingRow
        icon="person-circle"
        title="Personal information"
        subtitle={user?.profile.emailNormalized || "Name and profile details"}
        onPress={() => router.push("/secondary/personal-information" as never)}
      />
      <SettingRow
        icon="accessibility"
        title="Accessibility"
        subtitle="Text size, contrast, sound and vibration"
        onPress={() => router.push("/secondary/accessibility" as never)}
      />
      <SettingRow
        icon="notifications"
        title="Notifications"
        subtitle="Reminder sound and notification preferences"
        onPress={() => router.push("/secondary/notifications" as never)}
      />
      <SettingRow
        icon="shield-checkmark"
        title="Privacy and sharing"
        subtitle="Control what your Care Taker can see"
        onPress={() => router.push("/secondary/sharing" as never)}
      />
      <SettingRow
        icon="lock-closed"
        title="Privacy and security"
        subtitle="Password, alerts and connected devices"
        onPress={() => router.push("/secondary/security" as never)}
      />
      <SettingRow
        icon="help-circle"
        title="Help and support"
        subtitle="Get help using the app"
        onPress={() => router.push("/secondary/help" as never)}
      />

      <LargeActionButton
        label="Log out"
        icon="log-out-outline"
        variant="secondary"
        onPress={handleLogout}
      />
    </Screen>
  );
}
