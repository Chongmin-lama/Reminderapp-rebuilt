import { useEffect, useState } from "react";
import { Alert, Switch, Text, TextInput, View } from "react-native";
import { router } from "expo-router";

import { AppIcon } from "@/components/app-icon";
import { TimeWheelField } from "@/components/time-wheel-field";
import {
  AdminButton,
  AdminCard,
  AdminHeader,
  AdminIcon,
  AdminListRow,
  AdminScreen,
  AdminSectionTitle,
  adminColors,
} from "@/components/admin/admin-ui";
import {
  fetchAdminSystemSettings,
  updateAdminSystemSettings,
} from "@/services/api/admin";
import { ApiClientError } from "@/services/api/client";

function SettingInput({
  label,
  value,
  onChangeText,
  suffix,
  keyboardType = "number-pad",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  suffix: string;
  keyboardType?: "number-pad" | "default";
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">{label}</Text>
      <View className="min-h-14 flex-row items-center rounded-xl border border-slate-200 bg-white px-4">
        <TextInput
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          className="flex-1 py-4 text-base text-brand-text"
        />
        <Text className="ml-2 text-sm font-semibold text-[#687572]">{suffix}</Text>
      </View>
    </View>
  );
}

function timeStringToMinute(value: string) {
  const [h, m] = value.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export default function AdminSettingsScreen() {
  const [missedTaskDelay, setMissedTaskDelay] = useState("30");
  const [checkInTime, setCheckInTime] = useState("08:00");
  const [imageSize, setImageSize] = useState("5");
  const [voiceLength, setVoiceLength] = useState("30");
  const [otpExpiry, setOtpExpiry] = useState("5");
  const [retentionDays, setRetentionDays] = useState("365");
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    fetchAdminSystemSettings()
      .then(({ data }) => {
        const s = data.settings;
        setMissedTaskDelay(String(s.defaultMissedTaskAlertMinutes));
        setCheckInTime(
          `${String(Math.floor(s.defaultCheckInTimeMinute / 60)).padStart(2, "0")}:${String(s.defaultCheckInTimeMinute % 60).padStart(2, "0")}`,
        );
        setImageSize(String(Math.round(s.maximumImageBytes / (1024 * 1024))));
        setVoiceLength(String(s.maximumVoiceSeconds));
        setOtpExpiry(String(s.otpExpiryMinutes));
        setRetentionDays(String(s.auditRetentionDays));
        setMaintenanceMode(s.maintenanceMode);
        setLoaded(true);
      })
      .catch(() => {
        // Keep the form usable with defaults when settings can't be loaded.
        setLoaded(true);
      });
  }, []);

  const update = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setHasChanges(true);
    setSavedMessage("");
    setErrorMessage("");
  };

  const saveSettings = async () => {
    setSaving(true);
    setSavedMessage("");
    setErrorMessage("");

    const parsedMissedDelay = parseInt(missedTaskDelay, 10);
    const parsedImageSize = parseInt(imageSize, 10);
    const parsedVoiceLength = parseInt(voiceLength, 10);
    const parsedOtpExpiry = parseInt(otpExpiry, 10);
    const parsedRetentionDays = parseInt(retentionDays, 10);
    const parsedCheckInMinute = timeStringToMinute(checkInTime);

    // Catch NaN before sending to the server
    const invalidFields: string[] = [];
    if (isNaN(parsedMissedDelay) || parsedMissedDelay < 1 || parsedMissedDelay > 1440)
      invalidFields.push("Missed-task alert delay (1–1440 minutes)");
    if (isNaN(parsedImageSize) || parsedImageSize < 1 || parsedImageSize > 50)
      invalidFields.push("Image size (1–50 MB)");
    if (isNaN(parsedVoiceLength) || parsedVoiceLength < 5 || parsedVoiceLength > 300)
      invalidFields.push("Voice-note length (5–300 seconds)");
    if (isNaN(parsedOtpExpiry) || parsedOtpExpiry < 1 || parsedOtpExpiry > 60)
      invalidFields.push("OTP expiry (1–60 minutes)");
    if (isNaN(parsedRetentionDays) || parsedRetentionDays < 7 || parsedRetentionDays > 3650)
      invalidFields.push("Audit retention (7–3650 days)");

    if (invalidFields.length > 0) {
      setErrorMessage(`Fix these fields: ${invalidFields.join(", ")}.`);
      setSaving(false);
      return;
    }

    try {
      const payload = {
        defaultMissedTaskAlertMinutes: parsedMissedDelay,
        defaultCheckInTimeMinute: parsedCheckInMinute,
        maximumImageBytes: parsedImageSize * 1024 * 1024,
        maximumVoiceSeconds: parsedVoiceLength,
        otpExpiryMinutes: parsedOtpExpiry,
        auditRetentionDays: parsedRetentionDays,
        maintenanceMode,
      };
      await updateAdminSystemSettings(payload);
      setHasChanges(false);
      setSavedMessage("Settings saved successfully.");
    } catch (err) {
      if (err instanceof ApiClientError && err.fieldErrors) {
        const fields = Object.entries(err.fieldErrors)
          .map(([field, msg]) => `${field}: ${msg}`)
          .join("\n");
        setErrorMessage(`Fix these fields:\n${fields}`);
      } else {
        setErrorMessage(
          err instanceof ApiClientError ? err.message : "Could not save settings.",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleMaintenance = (nextValue: boolean) => {
    if (!nextValue) {
      setMaintenanceMode(false);
      setHasChanges(true);
      setSavedMessage("");
      return;
    }

    Alert.alert(
      "Enable maintenance mode?",
      "Users will be unable to start new sessions until you save and disable maintenance mode.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Enable",
          style: "destructive",
          onPress: () => {
            setMaintenanceMode(true);
            setHasChanges(true);
            setSavedMessage("");
          },
        },
      ],
    );
  };

  return (
    <AdminScreen>
      <AdminHeader
        eyebrow="PLATFORM CONTROLS"
        title="System settings"
        subtitle="Manage safe defaults, limits, and service-wide behavior."
        actionIcon="person-circle-outline"
        actionLabel="Open admin profile"
        onAction={() => router.push("/admin/admin-profile" as never)}
      />

      {savedMessage ? (
        <View
          accessibilityRole="alert"
          className="flex-row items-center gap-3 rounded-xl border border-slate-200 bg-green-100 p-4"
        >
          <AppIcon name="checkmark-circle" size={22} color="#2E9D61" />
          <Text className="flex-1 font-bold text-brand-text">{savedMessage}</Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4"
        >
          <Text className="font-bold text-brand-error">{errorMessage}</Text>
        </View>
      ) : null}

      <AdminSectionTitle title="Reminder defaults" />
      <AdminCard>
        <View className="mb-4 flex-row items-center gap-3">
          <AdminIcon name="notifications-outline" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Default timing</Text>
            <Text className="mt-1 text-sm text-[#687572]">
              Used when a Care Taker does not choose a custom value.
            </Text>
          </View>
        </View>
        <SettingInput
          label="Missed-task alert delay"
          value={missedTaskDelay}
          onChangeText={update(setMissedTaskDelay)}
          suffix="minutes"
        />
        <View className="mb-4">
          <TimeWheelField
            label="Default daily check-in time"
            value={checkInTime}
            onChange={update(setCheckInTime)}
          />
        </View>
      </AdminCard>

      <AdminSectionTitle title="Upload and verification limits" />
      <AdminCard>
        <SettingInput
          label="Maximum completion image size"
          value={imageSize}
          onChangeText={update(setImageSize)}
          suffix="MB"
        />
        <SettingInput
          label="Maximum voice-note length"
          value={voiceLength}
          onChangeText={update(setVoiceLength)}
          suffix="seconds"
        />
        <SettingInput
          label="OTP expiry"
          value={otpExpiry}
          onChangeText={update(setOtpExpiry)}
          suffix="minutes"
        />
      </AdminCard>

      <AdminSectionTitle title="Communication" />
      <AdminListRow
        icon="document-text-outline"
        title="Notification templates"
        subtitle="Edit task, check-in, access, and system messages"
        detail="6 active templates"
        onPress={() => router.push("/admin/notification-templates" as never)}
      />
      <AdminListRow
        icon="notifications-outline"
        title="Notification delivery"
        subtitle="Inspect queued, delivered, and failed messages"
        onPress={() => router.push("/admin/notification-status" as never)}
      />

      <AdminSectionTitle title="Data retention" />
      <AdminCard>
        <View className="mb-4 flex-row items-start gap-3">
          <AdminIcon name="history" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Audit-log retention</Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">
              Deletion follows the configured retention workflow and is recorded.
            </Text>
          </View>
        </View>
        <SettingInput
          label="Keep audit records for"
          value={retentionDays}
          onChangeText={update(setRetentionDays)}
          suffix="days"
        />
      </AdminCard>

      <AdminSectionTitle title="Maintenance" />
      <AdminCard className={maintenanceMode ? "border-brand-error" : ""}>
        <View className="flex-row items-center gap-3">
          <AdminIcon name="settings-outline" tone={maintenanceMode ? "error" : "neutral"} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Maintenance mode</Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">
              Pause new user sessions while essential work is performed.
            </Text>
          </View>
          <Switch
            value={maintenanceMode}
            onValueChange={toggleMaintenance}
            trackColor={{ false: "#CBD5E1", true: adminColors.error }}
            thumbColor="#FFFFFF"
          />
        </View>
        {maintenanceMode ? (
          <View className="mt-4 flex-row items-start gap-2 rounded-xl bg-red-50 p-3">
            <AppIcon name="warning-outline" size={19} color={adminColors.error} />
            <Text className="flex-1 text-sm leading-5 text-brand-error">
              Maintenance mode is active. Save to apply this change to the server.
            </Text>
          </View>
        ) : null}
      </AdminCard>

      <AdminButton
        label={saving ? "Saving…" : hasChanges ? "Save changes" : "Settings up to date"}
        icon="save-outline"
        onPress={saveSettings}
        disabled={!hasChanges || saving || !loaded}
      />
    </AdminScreen>
  );
}
