import { router } from "expo-router";
import { Text, View } from "react-native";

import { Card, Screen } from "@/components/app-ui";
import { useAuth } from "@/services/auth/auth-context";
import {
  LargeActionButton,
  SecondaryPageHeader,
  SettingRow,
} from "@/components/secondary-ui";

export default function SecondaryProfileScreen() {
  const { signOut } = useAuth();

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
          <Text className="text-4xl font-semibold text-brand-navy">RS</Text>
        </View>
        <Text className="mt-3 text-2xl font-semibold text-brand-text">
          Ram Shrestha
        </Text>
        <Text className="mt-1 text-sm font-semibold text-[#4E5668]">
          Connected to Maya · Care Taker
        </Text>
        <View className="mt-3 rounded-full bg-brand-success px-4 py-1.5">
          <Text className="text-xs font-semibold text-white">TRUSTED DEVICE</Text>
        </View>
      </Card>

      <SettingRow
        icon="person-circle"
        title="Personal information"
        subtitle="Name and profile details"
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
