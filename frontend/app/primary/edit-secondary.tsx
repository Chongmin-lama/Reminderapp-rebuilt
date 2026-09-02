import { AppIcon } from "@/components/app-icon";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

function EditField({ label, value, onChangeText, keyboardType = "default" }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "phone-pad";
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholderTextColor="#7A8190"
        className="min-h-14 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-brand-text"
      />
    </View>
  );
}

export default function EditSecondaryScreen() {
  const [fullName, setFullName] = useState("Ram Shrestha");
  const [relationship, setRelationship] = useState("Father");
  const [phone, setPhone] = useState("9812345678");
  const [dateOfBirth, setDateOfBirth] = useState("15 May 1956");
  const [photoChanged, setPhotoChanged] = useState(false);
  const [message, setMessage] = useState("");

  const save = () => {
    if (!fullName.trim() || !relationship.trim()) {
      setMessage("Name and relationship are required.");
      return;
    }
    setMessage("Personal details saved for this prototype.");
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader showBack eyebrow="PERSONAL DETAILS" title="Edit Ram's profile" subtitle="Keep contact and relationship details up to date." />

      <PrimaryCard className="items-center bg-brand-aqua py-6">
        <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
          <Text className="text-4xl font-semibold text-brand-navy">RS</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPhotoChanged((current) => !current)}
          className="mt-3 min-h-12 flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 active:opacity-75"
        >
          <AppIcon name={photoChanged ? "refresh-outline" : "camera-outline"} size={21} color={primaryColors.navy} />
          <Text className="ml-2 font-semibold text-brand-text">{photoChanged ? "Photo selected" : "Change photo"}</Text>
        </Pressable>
      </PrimaryCard>

      <EditField label="Full name" value={fullName} onChangeText={setFullName} />
      <EditField label="Relationship" value={relationship} onChangeText={setRelationship} />
      <EditField label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <EditField label="Date of birth" value={dateOfBirth} onChangeText={setDateOfBirth} />

      {message ? (
        <PrimaryCard className={message.startsWith("Personal") ? "bg-green-50" : "bg-red-50"}>
          <Text className={`text-sm font-bold ${message.startsWith("Personal") ? "text-brand-success" : "text-brand-error"}`}>{message}</Text>
        </PrimaryCard>
      ) : null}

      <View className="gap-3">
        <PrimaryButton label="Save personal details" icon="checkmark-circle-outline" onPress={save} />
        <PrimaryButton label="Cancel" variant="secondary" onPress={() => router.back()} />
      </View>
    </PrimaryScreen>
  );
}
