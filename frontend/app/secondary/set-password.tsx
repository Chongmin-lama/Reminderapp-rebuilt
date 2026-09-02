import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { changePassword } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";
import { saveAccessToken } from "@/services/auth/session-storage";

/**
 * Forced password change for a Secondary user who was given a temporary
 * password by their caregiver.
 *
 * Deliberately outside the RoleGuard's normal flow: the guard redirects here,
 * so this screen must not itself be blocked by the same condition.
 *
 * Styled to the Secondary user's accessibility baseline: large type, large
 * targets, one action, plain language.
 */
export default function SetPasswordScreen() {
  const { refresh, signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = Boolean(currentPassword && passwordsMatch && !isSubmitting);

  const handleSubmit = async () => {
    if (!canSubmit) return;

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const response = await changePassword({ currentPassword, newPassword });
      // The server issues a fresh token because the old one was retired.
      await saveAccessToken(response.data.tokens.accessToken);
      await refresh();
      router.replace("/secondary" as never);
    } catch (caughtError) {
      if (caughtError instanceof ApiClientError) {
        setError(caughtError.message);
        setFieldErrors(caughtError.fieldErrors || {});
      } else {
        setError("Your password could not be changed. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "bottom"]}>
      <View className="flex-1 px-6 py-8">
        <View className="mb-6 items-center">
          <View className="h-20 w-20 items-center justify-center rounded-3xl bg-brand-aqua">
            <AppIcon name="lock-closed-outline" size={40} color="#123F4A" />
          </View>
          <Text className="mt-5 text-center text-3xl font-bold text-brand-text">
            Choose your password
          </Text>
          <Text className="mt-3 text-center text-lg leading-7 text-[#4A5568]">
            This keeps your account private. Only you will know it.
          </Text>
        </View>

        <Text className="mb-2 text-lg font-semibold text-brand-text">
          The password you were given
        </Text>
        <TextInput
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Temporary password"
          placeholderTextColor="#7A8190"
          className="mb-1 min-h-16 rounded-2xl border-2 border-slate-200 bg-white px-5 text-xl text-brand-text"
        />
        {fieldErrors.currentPassword ? (
          <Text className="mb-3 text-base font-semibold text-brand-error">
            {fieldErrors.currentPassword}
          </Text>
        ) : (
          <View className="mb-3" />
        )}

        <Text className="mb-2 text-lg font-semibold text-brand-text">Your new password</Text>
        <TextInput
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="At least 8 characters"
          placeholderTextColor="#7A8190"
          className="mb-1 min-h-16 rounded-2xl border-2 border-slate-200 bg-white px-5 text-xl text-brand-text"
        />
        {fieldErrors.newPassword ? (
          <Text className="mb-3 text-base font-semibold text-brand-error">
            {fieldErrors.newPassword}
          </Text>
        ) : (
          <Text className="mb-3 text-base text-[#687572]">
            Use 8 or more characters with a letter and a number.
          </Text>
        )}

        <Text className="mb-2 text-lg font-semibold text-brand-text">Type it again</Text>
        <TextInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Repeat your new password"
          placeholderTextColor="#7A8190"
          className="min-h-16 rounded-2xl border-2 border-slate-200 bg-white px-5 text-xl text-brand-text"
        />
        {confirmPassword.length > 0 && !passwordsMatch ? (
          <Text className="mt-2 text-base font-semibold text-brand-error">
            These two do not match yet.
          </Text>
        ) : null}

        {error ? (
          <View className="mt-4 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
            <Text className="text-base font-semibold text-brand-error">{error}</Text>
          </View>
        ) : null}

        <View className="flex-1" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save my new password"
          accessibilityState={{ disabled: !canSubmit, busy: isSubmitting }}
          disabled={!canSubmit}
          onPress={handleSubmit}
          className={`min-h-16 flex-row items-center justify-center rounded-2xl bg-brand-navy px-6 active:opacity-80 ${
            canSubmit ? "" : "opacity-40"
          }`}
        >
          {isSubmitting ? <ActivityIndicator color="white" /> : null}
          <Text className={`text-xl font-bold text-white ${isSubmitting ? "ml-3" : ""}`}>
            {isSubmitting ? "Saving…" : "Save my password"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={signOut}
          className="mt-3 min-h-14 items-center justify-center rounded-2xl active:opacity-70"
        >
          <Text className="text-lg font-semibold text-[#687572]">Log out instead</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
