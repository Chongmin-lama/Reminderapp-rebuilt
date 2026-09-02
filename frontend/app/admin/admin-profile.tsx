import { Alert, Text, View } from "react-native";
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

export default function AdminProfileScreen() {
  const { signOut } = useAuth();

  // Clearing the session is what actually logs the admin out. Navigating away
  // while the token is still stored would let the route guard send them back.
  const handleLogout = async () => {
    await signOut();
    router.replace("/admin-login" as never);
  };

  return (
    <AdminScreen>
      <AdminHeader eyebrow="ADMIN ACCOUNT" title="My profile" subtitle="Review your administrator account and security." showBack />

      <AdminCard className="items-center bg-brand-aqua py-6">
        <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
          <Text className="text-3xl font-bold text-brand-navy">SA</Text>
        </View>
        <Text className="mt-3 text-2xl font-semibold text-brand-text">System Administrator</Text>
        <Text className="mt-1 text-sm font-semibold text-[#687572]">admin@careplatform.local</Text>
        <View className="mt-3">
          <AdminPill label="ADMIN - ACTIVE" tone="success" />
        </View>
      </AdminCard>

      <AdminSectionTitle title="Account details" />
      <AdminCard>
        {[
          { label: "Role", value: "System administrator" },
          { label: "Timezone", value: "Asia/Kathmandu" },
          { label: "Last login", value: "Today, 11:03 AM" },
          { label: "Account created", value: "12 January 2026" },
        ].map((item, index, values) => (
          <View key={item.label}>
            <View className="min-h-14 justify-center">
              <Text className="text-xs font-semibold uppercase tracking-[1px] text-[#687572]">{item.label}</Text>
              <Text className="mt-1 text-base font-semibold text-brand-text">{item.value}</Text>
            </View>
            {index < values.length - 1 ? <View className="h-px bg-slate-200" /> : null}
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
        onPress={() => Alert.alert("Not available yet", "Two-factor authentication is not implemented in this build.")}
      />
      <AdminListRow
        icon="phone-portrait-outline"
        title="Signed-in device"
        subtitle="Windows development session - active now"
        detail="1 active session"
        onPress={() => Alert.alert("Not available yet", "A session list is not implemented. Changing your password signs out other sessions.")}
      />

      <View className="mt-2 gap-3">
        <AdminButton
          label="Log out"
          icon="log-out-outline"
          variant="secondary"
          onPress={handleLogout}
        />
      </View>
      <Text className="mt-4 text-center text-sm leading-5 text-[#687572]">Administrative actions are recorded in the system audit log.</Text>
    </AdminScreen>
  );
}
