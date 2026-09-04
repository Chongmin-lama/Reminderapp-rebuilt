import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { Card, Screen } from "@/components/app-ui";
import { SecondaryPageHeader } from "@/components/secondary-ui";
import { changePassword } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";
import { saveAccessToken } from "@/services/auth/session-storage";

export default function SecondaryChangePasswordScreen() {
  const { refresh } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const canSave = Boolean(
    currentPassword &&
    newPassword &&
    newPassword === confirmPassword &&
    !isSaving,
  );

  const save = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setError("");
    try {
      const response = await changePassword({ currentPassword, newPassword });
      await saveAccessToken(response.data.tokens.accessToken);
      await refresh();
      router.back();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Your password could not be changed. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="SIGN-IN SECURITY"
        title="Change password"
        subtitle="Use a password only you know."
        showBack
      />

      <Card>
        <Text className="mb-2 text-sm font-semibold text-brand-text">
          Current password
        </Text>
        <TextInput
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Current password"
          placeholderTextColor="#7A8190"
          className="mb-5 min-h-14 rounded-2xl border border-slate-200 bg-white px-4 text-base text-brand-text"
        />
        <Text className="mb-2 text-sm font-semibold text-brand-text">
          New password
        </Text>
        <TextInput
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="At least 8 characters"
          placeholderTextColor="#7A8190"
          className="mb-2 min-h-14 rounded-2xl border border-slate-200 bg-white px-4 text-base text-brand-text"
        />
        <Text className="mb-5 text-sm text-[#687572]">
          Use 8 or more characters with a letter and a number.
        </Text>
        <Text className="mb-2 text-sm font-semibold text-brand-text">
          Confirm new password
        </Text>
        <TextInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Repeat your new password"
          placeholderTextColor="#7A8190"
          className="min-h-14 rounded-2xl border border-slate-200 bg-white px-4 text-base text-brand-text"
        />
      </Card>

      {confirmPassword.length > 0 && newPassword !== confirmPassword ? (
        <Text className="mb-4 font-semibold text-brand-error">
          The passwords do not match.
        </Text>
      ) : null}
      {error ? (
        <Text className="mb-4 rounded-2xl bg-brand-error/10 p-4 font-semibold text-brand-error">
          {error}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave, busy: isSaving }}
        disabled={!canSave}
        onPress={save}
        className={`min-h-14 flex-row items-center justify-center rounded-2xl bg-brand-navy active:opacity-75 ${canSave ? "" : "opacity-40"}`}
      >
        {isSaving ? <ActivityIndicator color="white" /> : null}
        <Text className={`font-bold text-white ${isSaving ? "ml-3" : ""}`}>
          {isSaving ? "Saving…" : "Save password"}
        </Text>
      </Pressable>
    </Screen>
  );
}
