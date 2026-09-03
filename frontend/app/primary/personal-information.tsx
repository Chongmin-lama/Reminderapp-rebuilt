import { AppIcon } from "@/components/app-icon";
import { ApiClientError } from "@/services/api/client";
import { updateCurrentUser } from "@/services/api/auth";
import { useAuth } from "@/services/auth/auth-context";
import { useEffect, useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from "react-native";

import {
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

type ProfileDetails = {
  name: string;
  phone: string;
  email: string;
  timezone: string;
};

const timezones = [
  { value: "Asia/Kathmandu", label: "Kathmandu", offset: "UTC +05:45" },
  { value: "Asia/Kolkata", label: "Kolkata", offset: "UTC +05:30" },
  { value: "UTC", label: "UTC", offset: "UTC +00:00" },
];

function ProfileField({
  label,
  value,
  onChangeText,
  icon,
  keyboardType = "default",
  autoCapitalize = "sentences",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  icon: PrimaryIconName;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: "none" | "sentences" | "words";
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
        <AppIcon name={icon} size={21} color={primaryColors.navy} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          className="ml-3 flex-1 py-4 text-base text-brand-text"
          placeholderTextColor="#7A8190"
        />
      </View>
    </View>
  );
}

export default function PersonalInformationScreen() {
  const { user, refresh } = useAuth();
  const profile = user?.profile;
  const initialDetails: ProfileDetails = {
    name: profile?.fullName || "",
    phone: profile?.phoneE164 || "",
    email: profile?.emailNormalized || "",
    timezone: profile?.timezone || "Asia/Kathmandu",
  };
  const [details, setDetails] = useState(initialDetails);
  const [savedDetails, setSavedDetails] = useState(initialDetails);
  const [showSaved, setShowSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const nextDetails: ProfileDetails = {
      name: profile?.fullName || "",
      phone: profile?.phoneE164 || "",
      email: profile?.emailNormalized || "",
      timezone: profile?.timezone || "Asia/Kathmandu",
    };
    setDetails(nextDetails);
    setSavedDetails(nextDetails);
  }, [
    user?.id,
    profile?.fullName,
    profile?.phoneE164,
    profile?.emailNormalized,
    profile?.timezone,
  ]);

  const update = (key: keyof ProfileDetails, value: string) => {
    setDetails((current) => ({ ...current, [key]: value }));
    setShowSaved(false);
  };

  const nameIsValid = details.name.trim().length >= 2;
  const phoneIsValid = details.phone.replace(/\D/g, "").length >= 7;
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim());
  const isValid = nameIsValid && phoneIsValid && emailIsValid;
  const isDirty =
    details.name !== savedDetails.name ||
    details.phone !== savedDetails.phone ||
    details.email !== savedDetails.email ||
    details.timezone !== savedDetails.timezone;

  const saveChanges = async () => {
    if (!isValid || !isDirty) return;
    const cleanDetails = {
      ...details,
      name: details.name.trim(),
      phone: details.phone.trim(),
      email: details.email.trim().toLowerCase(),
    };
    setIsSaving(true);
    setSaveError(null);
    setShowSaved(false);
    try {
      await updateCurrentUser({
        fullName: cleanDetails.name,
        phone: cleanDetails.phone,
        email: cleanDetails.email,
        timezone: cleanDetails.timezone,
      });
      setDetails(cleanDetails);
      setSavedDetails(cleanDetails);
      await refresh();
      setShowSaved(true);
    } catch (error) {
      setSaveError(
        error instanceof ApiClientError
          ? error.message
          : "Could not save your profile. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="PROFILE DETAILS"
        title="Personal information"
        subtitle="Keep your contact details and timezone up to date."
      />

      {showSaved ? (
        <View
          accessibilityRole="alert"
          className="mb-3 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-green-100 p-4"
        >
          <AppIcon
            name="checkmark-circle"
            size={24}
            color={primaryColors.success}
          />
          <Text className="flex-1 font-bold text-brand-text">
            Your profile changes have been saved.
          </Text>
        </View>
      ) : null}

      {saveError ? (
        <View
          accessibilityRole="alert"
          className="mb-3 rounded-2xl border border-brand-error/30 bg-red-50 p-4"
        >
          <Text className="font-bold text-brand-error">{saveError}</Text>
        </View>
      ) : null}

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="person-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">
              Care Taker account
            </Text>
            <Text className="mt-1 text-sm leading-5 text-[#4E5668]">
              These details identify you to the people you support.
            </Text>
          </View>
        </View>
      </PrimaryCard>

      <PrimaryCard>
        <ProfileField
          label="Full name"
          icon="person-outline"
          value={details.name}
          onChangeText={(value) => update("name", value)}
          autoCapitalize="words"
        />
        {!nameIsValid ? (
          <Text className="-mt-2 mb-4 text-sm font-bold text-brand-error">
            Enter at least two characters.
          </Text>
        ) : null}

        <ProfileField
          label="Phone number"
          icon="call-outline"
          value={details.phone}
          onChangeText={(value) => update("phone", value)}
          keyboardType="phone-pad"
        />
        {!phoneIsValid ? (
          <Text className="-mt-2 mb-4 text-sm font-bold text-brand-error">
            Enter a valid phone number.
          </Text>
        ) : null}

        <ProfileField
          label="Email address"
          icon="mail-outline"
          value={details.email}
          onChangeText={(value) => update("email", value)}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        {!emailIsValid ? (
          <Text className="-mt-2 mb-2 text-sm font-bold text-brand-error">
            Enter a valid email address.
          </Text>
        ) : null}
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Timezone
      </Text>
      <PrimaryCard>
        <Text className="mb-3 text-sm leading-5 text-[#687572]">
          Reminder times and daily reports follow this timezone.
        </Text>
        <View className="gap-2">
          {timezones.map((item) => {
            const selected = details.timezone === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => update("timezone", item.value)}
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
                  color={primaryColors.navy}
                />
              </Pressable>
            );
          })}
        </View>
      </PrimaryCard>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !isValid || !isDirty || isSaving }}
        disabled={!isValid || !isDirty || isSaving}
        onPress={saveChanges}
        className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-navy px-5 py-4 active:opacity-75 ${
          !isValid || !isDirty || isSaving ? "opacity-40" : ""
        }`}
      >
        <AppIcon name="checkmark" size={22} color={primaryColors.white} />
        <Text className="text-base font-semibold text-white">
          {isSaving ? "Saving..." : isDirty ? "Save changes" : "Changes saved"}
        </Text>
      </Pressable>
    </PrimaryScreen>
  );
}
