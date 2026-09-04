import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { AppIcon } from "@/components/app-icon";
import { Card, Screen } from "@/components/app-ui";
import {
  LargeActionButton,
  SecondaryPageHeader,
} from "@/components/secondary-ui";
import { normalizePrimaryPhone, updateCurrentUser } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";

function Field({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "email-address" | "phone-pad";
  placeholder?: string;
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        autoCapitalize={keyboardType === "email-address" ? "none" : "words"}
        className="min-h-14 rounded-2xl border border-slate-200 bg-white px-4 text-base text-brand-text"
        placeholderTextColor="#7A8190"
      />
    </View>
  );
}

const timezones = [
  { value: "Asia/Kathmandu", label: "Kathmandu", offset: "UTC +05:45" },
  { value: "Asia/Kolkata", label: "Kolkata", offset: "UTC +05:30" },
  { value: "UTC", label: "UTC", offset: "UTC +00:00" },
];

function isValidDateOfBirth(value: string) {
  if (!value.trim()) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date <= new Date()
  );
}

function isValidPhone(value: string) {
  if (!value.trim()) return true;
  return Boolean(normalizePrimaryPhone(value));
}

function parseDateOfBirth(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  const date = new Date();
  date.setFullYear(date.getFullYear() - 18);
  return date;
}

function formatDateOfBirth(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function displayDateOfBirth(value: string) {
  if (!isValidDateOfBirth(value)) return "Select your date of birth";
  return parseDateOfBirth(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function PersonalInformationScreen() {
  const { user, refresh } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [timezone, setTimezone] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setFullName(user?.profile.fullName || "");
    setPhone(user?.profile.phoneE164 || "");
    setDateOfBirth(user?.profile.dateOfBirth || "");
    setTimezone(user?.profile.timezone || "Asia/Kathmandu");
  }, [user]);

  const handleSave = async () => {
    if (
      !fullName.trim() ||
      !isValidPhone(phone) ||
      !isValidDateOfBirth(dateOfBirth) ||
      isSaving
    )
      return;

    setIsSaving(true);
    setError("");
    setSaved(false);

    try {
      const normalizedPhone = phone.trim()
        ? normalizePrimaryPhone(phone)
        : null;

      await updateCurrentUser({
        fullName: fullName.trim(),
        ...(normalizedPhone ? { phone: normalizedPhone } : {}),
        ...(dateOfBirth.trim() ? { dateOfBirth: dateOfBirth.trim() } : {}),
        ...(timezone.trim() ? { timezone: timezone.trim() } : {}),
      });
      await refresh();
      setSaved(true);
    } catch (saveError) {
      setError(
        saveError instanceof ApiClientError
          ? saveError.message
          : "Your information could not be saved. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    if (event.type === "dismissed") {
      setShowDatePicker(false);
      return;
    }

    if (selectedDate) {
      setDateOfBirth(formatDateOfBirth(selectedDate));
    }
    if (Platform.OS === "android") setShowDatePicker(false);
  };

  if (!user) {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center py-24">
          <ActivityIndicator size="large" color="#123F4A" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <SecondaryPageHeader
        eyebrow="MY ACCOUNT"
        title="Personal information"
        subtitle="Keep your profile details up to date."
        showBack
      />

      <Card>
        <Field label="Full name" value={fullName} onChangeText={setFullName} />
        <Field
          label="Phone number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
        />
        {!isValidPhone(phone) ? (
          <Text className="-mt-2 mb-4 text-sm font-bold text-brand-error">
            Enter a valid number, such as 9812345678 or +9779812345678.
          </Text>
        ) : null}
        <View className="mb-4">
          <Text className="mb-2 text-sm font-semibold text-brand-text">
            Date of birth
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose date of birth"
            onPress={() => setShowDatePicker(true)}
            className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4 active:opacity-75"
          >
            <AppIcon name="calendar" size={21} color="#123F4A" />
            <Text
              className={`ml-3 flex-1 text-base ${dateOfBirth ? "text-brand-text" : "text-[#7A8190]"}`}
            >
              {displayDateOfBirth(dateOfBirth)}
            </Text>
            <AppIcon name="chevron-forward" size={20} color="#123F4A" />
          </Pressable>
        </View>
        {!isValidDateOfBirth(dateOfBirth) ? (
          <Text className="-mt-2 mb-4 text-sm font-bold text-brand-error">
            Enter a valid date in YYYY-MM-DD format.
          </Text>
        ) : null}
      </Card>

      {showDatePicker && Platform.OS === "android" ? (
        <DateTimePicker
          value={parseDateOfBirth(dateOfBirth)}
          mode="date"
          maximumDate={new Date()}
          onChange={handleDateChange}
        />
      ) : null}

      {showDatePicker && Platform.OS === "ios" ? (
        <Modal
          transparent
          animationType="slide"
          visible
          onRequestClose={() => setShowDatePicker(false)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="rounded-t-3xl bg-white px-5 pb-8 pt-4">
              <View className="mb-2 flex-row items-center justify-between">
                <Text className="text-lg font-bold text-brand-text">
                  Date of birth
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowDatePicker(false)}
                  className="rounded-xl bg-brand-aqua px-4 py-2"
                >
                  <Text className="font-bold text-brand-navy">Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={parseDateOfBirth(dateOfBirth)}
                mode="date"
                display="spinner"
                maximumDate={new Date()}
                onChange={handleDateChange}
                style={{ alignSelf: "center" }}
              />
            </View>
          </View>
        </Modal>
      ) : null}

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Timezone
      </Text>
      <Card>
        <Text className="mb-3 text-sm leading-5 text-[#687572]">
          Reminder times and daily check-ins follow this timezone.
        </Text>
        <View className="gap-2">
          {timezones.map((item) => {
            const selected = timezone === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setTimezone(item.value)}
                className={`min-h-14 flex-row items-center rounded-2xl border px-4 py-3 active:opacity-75 ${
                  selected
                    ? "border-brand-navy bg-brand-aqua"
                    : "border-black bg-white"
                }`}
              >
                <View className="flex-1">
                  <Text className="font-semibold text-brand-text">
                    {item.label}
                  </Text>
                  <Text className="mt-0.5 text-sm text-[#687572]">
                    {item.offset}
                  </Text>
                </View>
                <AppIcon
                  name={selected ? "radio-button-on" : "radio-button-off"}
                  size={24}
                  color="#123F4A"
                />
              </Pressable>
            );
          })}
        </View>
      </Card>

      {error ? (
        <Text className="mb-4 rounded-2xl bg-brand-error/10 p-4 text-base font-semibold text-brand-error">
          {error}
        </Text>
      ) : null}
      {saved ? (
        <Text className="mb-4 text-center text-base font-semibold text-brand-success">
          Your information was saved.
        </Text>
      ) : null}

      <LargeActionButton
        label={isSaving ? "Saving…" : "Save changes"}
        icon="checkmark-circle"
        disabled={
          !fullName.trim() ||
          !isValidPhone(phone) ||
          !isValidDateOfBirth(dateOfBirth) ||
          isSaving
        }
        onPress={handleSave}
      />
    </Screen>
  );
}
