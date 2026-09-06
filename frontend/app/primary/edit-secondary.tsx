import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import {
  listConnections,
  updateSecondaryProfile,
} from "@/services/api/care-connections";
import { ApiClientError } from "@/services/api/client";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

function EditField({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "phone-pad";
  placeholder?: string;
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor="#7A8190"
        className="min-h-14 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-brand-text"
      />
    </View>
  );
}

export default function EditSecondaryScreen() {
  const { id: secondaryUserId } = useLocalSearchParams<{ id?: string }>();

  const loader = useCallback(async () => {
    const { data } = await listConnections();
    const connection = secondaryUserId
      ? data.connections.find((c) => c.secondaryUser?.id === secondaryUserId)
      : data.connections[0];
    return connection ?? null;
  }, [secondaryUserId]);

  const { data: connection, isLoading, error, reload } = useApiResource(loader);

  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (connection) {
      setFullName(connection.secondaryUser?.fullName ?? "");
      setRelationship(connection.relationshipLabel ?? "");
      setPhone(connection.secondaryUser?.phone ?? "");
      setDateOfBirth(connection.secondaryUser?.dateOfBirth?.slice(0, 10) ?? "");
    }
  }, [connection]);

  const save = async () => {
    if (!fullName.trim() || !relationship.trim()) {
      setMessage("Name and relationship are required.");
      setIsError(true);
      return;
    }
    if (!connection) return;

    setSaving(true);
    setMessage("");
    try {
      await updateSecondaryProfile(connection.id, {
        fullName: fullName.trim(),
        relationshipLabel: relationship.trim(),
        phone: phone.trim() || undefined,
        dateOfBirth: dateOfBirth.trim() || undefined,
      });
      setMessage("Profile updated successfully.");
      setIsError(false);
    } catch (err) {
      setMessage(
        err instanceof ApiClientError ? err.message : "Could not save changes.",
      );
      setIsError(true);
    } finally {
      setSaving(false);
    }
  };

  const firstName = connection?.secondaryUser?.fullName?.split(" ")[0] ?? "their";
  const initials = (connection?.secondaryUser?.fullName ?? "")
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="PERSONAL DETAILS"
        title={connection ? `Edit ${firstName}'s profile` : "Edit profile"}
        subtitle="Keep contact and relationship details up to date."
      />

      {isLoading ? (
        <LoadingState message="Loading profile…" />
      ) : error && !connection ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <PrimaryCard className="items-center bg-brand-aqua py-6">
            <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
              <Text className="text-4xl font-semibold text-brand-navy">
                {initials || "?"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              className="mt-3 min-h-12 flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 active:opacity-75"
            >
              <AppIcon name="camera-outline" size={21} color={primaryColors.navy} />
              <Text className="ml-2 font-semibold text-brand-text">Change photo</Text>
            </Pressable>
          </PrimaryCard>

          <EditField label="Full name" value={fullName} onChangeText={setFullName} placeholder="Full name" />
          <EditField label="Relationship" value={relationship} onChangeText={setRelationship} placeholder="e.g. Father, Mother" />
          <EditField label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Optional" />
          <EditField label="Date of birth (YYYY-MM-DD)" value={dateOfBirth} onChangeText={setDateOfBirth} placeholder="Optional, e.g. 1956-05-15" />

          {message ? (
            <PrimaryCard className={isError ? "bg-red-50" : "bg-green-50"}>
              <Text className={`text-sm font-bold ${isError ? "text-brand-error" : "text-brand-success"}`}>
                {message}
              </Text>
            </PrimaryCard>
          ) : null}

          <View className="gap-3">
            <PrimaryButton
              label="Save personal details"
              icon="checkmark-circle-outline"
              onPress={save}
              busy={saving}
              disabled={saving}
            />
            <PrimaryButton label="Cancel" variant="secondary" onPress={() => router.back()} />
          </View>
        </>
      )}
    </PrimaryScreen>
  );
}
