import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { router } from "expo-router";

import { AppIcon } from "@/components/app-icon";
import { AdminButton, AdminCard, AdminHeader, AdminScreen, adminColors } from "@/components/admin/admin-ui";
import { changePassword } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { saveAccessToken } from "@/services/auth/session-storage";

function PasswordField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  const [visible, setVisible] = useState(false);

  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">{label}</Text>
      <View className="min-h-14 flex-row items-center rounded-xl border border-slate-200 px-4">
        <AppIcon name="lock-closed-outline" size={20} color={adminColors.navy} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          autoCapitalize="none"
          className="ml-3 flex-1 py-4 text-base text-brand-text"
        />
        <Pressable accessibilityLabel={visible ? "Hide password" : "Show password"} hitSlop={10} onPress={() => setVisible((current) => !current)}>
          <AppIcon name={visible ? "eye-off-outline" : "eye-outline"} size={21} color={adminColors.navy} />
        </Pressable>
      </View>
    </View>
  );
}

export default function AdminChangePasswordScreen() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const passwordsMatch = newPassword === confirmPassword;
  const canSubmit =
    currentPassword.length > 0 && newPassword.length >= 8 && passwordsMatch && !isSaving;

  const save = async () => {
    if (!canSubmit) return;

    setIsSaving(true);
    setError("");

    try {
      const response = await changePassword({ currentPassword, newPassword });

      // The server bumps credentialVersion, retiring every token issued before
      // now -- including this one. It returns a fresh token so the current
      // session survives while other sessions are genuinely ended.
      await saveAccessToken(response.data.tokens.accessToken);

      Alert.alert("Password changed", "Any other sessions have been signed out.", [
        { text: "Done", onPress: () => router.back() },
      ]);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Your password could not be changed. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminScreen>
      <AdminHeader eyebrow="ACCOUNT SECURITY" title="Change password" subtitle="Use at least eight characters and avoid reusing another password." showBack />

      <AdminCard>
        <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />
        <PasswordField label="New password" value={newPassword} onChangeText={setNewPassword} />
        <PasswordField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} />
        {confirmPassword && !passwordsMatch ? <Text className="mb-3 text-sm font-semibold text-brand-error">The new passwords do not match.</Text> : null}
        <View className="rounded-xl bg-brand-aqua p-3">
          <Text className="text-sm leading-5 text-brand-text">Changing the password should revoke other sessions and create an audit entry when the backend is connected.</Text>
        </View>
      </AdminCard>

      {error ? (
        <View className="mb-3 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
          <Text className="text-sm font-semibold text-brand-error">{error}</Text>
        </View>
      ) : null}

      <AdminButton
        label={isSaving ? "Saving…" : "Update password"}
        icon="save-outline"
        onPress={save}
        disabled={!canSubmit}
      />
    </AdminScreen>
  );
}
