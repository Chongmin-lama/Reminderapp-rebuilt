import { useEffect, useState } from "react";
import { Alert, Pressable, Switch, Text, TextInput, View } from "react-native";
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
import { fetchAdminSystemSettings } from "@/services/api/admin";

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
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <View className="min-h-14 flex-row items-center rounded-xl border border-slate-200 bg-white px-4">
        <TextInput
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          className="flex-1 py-4 text-base text-brand-text"
        />
        <Text className="ml-2 text-sm font-semibold text-[#687572]">
          {suffix}
        </Text>
      </View>
    </View>
  );
}

export default function AdminSettingsScreen() {
  const [missedTaskDelay, setMissedTaskDelay] = useState("30");
  const [checkInTime, setCheckInTime] = useState("08:00");
  const [imageSize, setImageSize] = useState("5");
  const [voiceLength, setVoiceLength] = useState("60");
  const [otpExpiry, setOtpExpiry] = useState("5");
  const [retentionDays, setRetentionDays] = useState("365");
  const [automaticProtection, setAutomaticProtection] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    fetchAdminSystemSettings()
      .then(({ data }) => {
        const settings = data.settings;
        setMissedTaskDelay(String(settings.defaultMissedTaskAlertMinutes));
        setCheckInTime(
          `${String(Math.floor(settings.defaultCheckInTimeMinute / 60)).padStart(2, "0")}:${String(settings.defaultCheckInTimeMinute % 60).padStart(2, "0")}`,
        );
        setImageSize(
          String(Math.round(settings.maximumImageBytes / (1024 * 1024))),
        );
        setVoiceLength(String(settings.maximumVoiceSeconds));
        setOtpExpiry(String(settings.otpExpiryMinutes));
        setRetentionDays(String(settings.auditRetentionDays));
        setMaintenanceMode(settings.maintenanceMode);
      })
      .catch(() => {
        // Keep the form usable when the settings endpoint is temporarily unavailable.
      });
  }, []);

  const update = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setHasChanges(true);
  };

  const saveSettings = () => {
    setHasChanges(false);
    Alert.alert(
      "Not saved",
      "Editing system settings from the app is not implemented. These values are read from the database; change them there for now.",
    );
  };

  const toggleMaintenance = (nextValue: boolean) => {
    if (!nextValue) {
      setMaintenanceMode(false);
      setHasChanges(true);
      return;
    }

    Alert.alert(
      "Enable maintenance mode?",
      "Users will be unable to start new sessions until maintenance mode is disabled.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Enable",
          style: "destructive",
          onPress: () => {
            setMaintenanceMode(true);
            setHasChanges(true);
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

      <AdminSectionTitle title="Reminder defaults" />
      <AdminCard>
        <View className="mb-4 flex-row items-center gap-3">
          <AdminIcon name="notifications-outline" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Default timing
            </Text>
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
        detail="99.2% delivered today"
        onPress={() => router.push("/admin/notification-status" as never)}
      />

      <AdminSectionTitle title="Account protection" />
      <AdminCard>
        <View className="flex-row items-center gap-3">
          <AdminIcon
            name="shield-checkmark-outline"
            tone={automaticProtection ? "success" : "neutral"}
          />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Automatic suspension rules
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">
              Temporarily limit repeated failed sign-ins and suspicious access.
            </Text>
          </View>
          <Switch
            value={automaticProtection}
            onValueChange={(value) => {
              setAutomaticProtection(value);
              setHasChanges(true);
            }}
            trackColor={{ false: "#CBD5E1", true: adminColors.blue }}
            thumbColor="#FFFFFF"
          />
        </View>
      </AdminCard>

      <AdminSectionTitle title="Data retention" />
      <AdminCard>
        <View className="mb-4 flex-row items-start gap-3">
          <AdminIcon name="history" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Audit-log retention
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">
              Deletion follows the configured retention workflow and is
              recorded.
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
          <AdminIcon
            name="settings-outline"
            tone={maintenanceMode ? "error" : "neutral"}
          />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Maintenance mode
            </Text>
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
            <AppIcon
              name="warning-outline"
              size={19}
              color={adminColors.error}
            />
            <Text className="flex-1 text-sm leading-5 text-brand-error">
              Maintenance mode will start after you save these settings.
            </Text>
          </View>
        ) : null}
      </AdminCard>

      <AdminButton
        label={hasChanges ? "Save changes" : "Settings saved"}
        icon="save-outline"
        onPress={saveSettings}
        disabled={!hasChanges}
      />
      <Pressable
        onPress={() =>
          Alert.alert(
            "Not available yet",
            "A settings change history is not implemented.",
          )
        }
        className="mt-3 min-h-12 flex-row items-center justify-center gap-2"
      >
        <AppIcon name="history" size={19} color={adminColors.navy} />
        <Text className="font-semibold text-brand-navy">
          View settings change history
        </Text>
      </Pressable>
    </AdminScreen>
  );
}
