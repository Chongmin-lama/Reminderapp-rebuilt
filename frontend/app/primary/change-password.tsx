import { AppIcon } from "@/components/app-icon";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";
import { changePassword as changePasswordRequest } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { saveAccessToken } from "@/services/auth/session-storage";

function PasswordField({
  label,
  value,
  onChangeText,
  visible,
  onToggleVisibility,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  visible: boolean;
  onToggleVisibility: () => void;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
        <AppIcon
          name="lock-closed-outline"
          size={21}
          color={primaryColors.navy}
        />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#7A8190"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          className="ml-3 flex-1 py-4 text-base text-brand-text"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}
          hitSlop={10}
          onPress={onToggleVisibility}
        >
          <AppIcon
            name={visible ? "eye-off-outline" : "eye-outline"}
            size={22}
            color={primaryColors.navy}
          />
        </Pressable>
      </View>
    </View>
  );
}

export default function ChangePasswordScreen() {
  const [isSaving, setIsSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const hasLength = newPassword.length >= 6;
  const hasLetter = /[A-Za-z]/.test(newPassword);
  const hasNumber = /\d/.test(newPassword);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit =
    currentPassword.length > 0 && hasLength && hasLetter && hasNumber && passwordsMatch;

  const updateField = (setter: (value: string) => void, value: string) => {
    setter(value);
    setError("");
    setSubmitted(false);
  };

  const changePassword = async () => {
    if (!canSubmit || isSaving) return;

    setIsSaving(true);
    setError("");

    try {
      const response = await changePasswordRequest({ currentPassword, newPassword });

      // The server retires every token issued before this moment and returns a
      // fresh one, so this session survives while other sessions genuinely end.
      await saveAccessToken(response.data.tokens.accessToken);

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSubmitted(true);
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
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="SIGN-IN SECURITY"
        title="Change password"
        subtitle="Choose a strong password that you do not use anywhere else."
      />

      {submitted ? (
        <View
          accessibilityRole="alert"
          className="mb-3 rounded-2xl border border-slate-200 bg-green-100 p-5"
        >
          <View className="items-center">
            <View className="h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white">
              <AppIcon
                name="checkmark-circle"
                size={30}
                color={primaryColors.success}
              />
            </View>
            <Text className="mt-3 text-center text-xl font-semibold text-brand-text">
              Password changed
            </Text>
            <Text className="mt-1 text-center text-sm leading-5 text-[#4E5668]">
              Your new password is saved for this prototype session.
            </Text>
          </View>
        </View>
      ) : null}

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="key-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Demo account reminder
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              The current demo password is 1.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <PrimaryCard>
        <PasswordField
          label="Current password"
          value={currentPassword}
          onChangeText={(value) => updateField(setCurrentPassword, value)}
          visible={showCurrent}
          onToggleVisibility={() => setShowCurrent((current) => !current)}
          placeholder="Enter your current password"
          autoComplete="current-password"
        />
        <PasswordField
          label="New password"
          value={newPassword}
          onChangeText={(value) => updateField(setNewPassword, value)}
          visible={showNew}
          onToggleVisibility={() => setShowNew((current) => !current)}
          placeholder="Enter a new password"
          autoComplete="new-password"
        />
        <PasswordField
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={(value) => updateField(setConfirmPassword, value)}
          visible={showConfirm}
          onToggleVisibility={() => setShowConfirm((current) => !current)}
          placeholder="Enter the new password again"
          autoComplete="new-password"
        />

        <View className="rounded-2xl bg-[#F3F5F8] p-4">
          <Text className="mb-2 font-semibold text-brand-text">
            Your new password needs:
          </Text>
          {[
            { label: "At least 6 characters", valid: hasLength },
            { label: "At least one letter", valid: hasLetter },
            { label: "At least one number", valid: hasNumber },
            { label: "Both passwords match", valid: passwordsMatch },
          ].map((item) => (
            <View key={item.label} className="mt-1 flex-row items-center gap-2">
              <AppIcon
                name={item.valid ? "checkmark-circle" : "ellipse-outline"}
                size={18}
                color={
                  item.valid ? primaryColors.success : primaryColors.muted
                }
              />
              <Text
                className={`text-sm font-semibold ${
                  item.valid ? "text-brand-success" : "text-[#687572]"
                }`}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        {error ? (
          <View
            accessibilityRole="alert"
            className="mt-4 flex-row items-start gap-2 rounded-2xl bg-red-100 p-3"
          >
            <AppIcon
              name="alert-circle"
              size={20}
              color={primaryColors.error}
            />
            <Text className="flex-1 text-sm font-bold leading-5 text-brand-error">
              {error}
            </Text>
          </View>
        ) : null}
      </PrimaryCard>

      {submitted ? (
        <PrimaryButton
          label="Return to security"
          icon="arrow-back"
          onPress={() => router.back()}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
          disabled={!canSubmit}
          onPress={changePassword}
          className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-navy px-5 py-4 active:opacity-75 ${
            canSubmit ? "" : "opacity-40"
          }`}
        >
          <AppIcon
            name="shield-checkmark-outline"
            size={22}
            color={primaryColors.white}
          />
          <Text className="text-base font-semibold text-white">
            Update password
          </Text>
        </Pressable>
      )}
    </PrimaryScreen>
  );
}
