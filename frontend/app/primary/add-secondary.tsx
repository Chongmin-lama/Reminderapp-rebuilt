import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { TimeWheelField } from "@/components/time-wheel-field";
import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  primaryColors,
} from "@/components/primary/primary-ui";
import { createSecondaryUser } from "@/services/api/care-connections";
import { ApiClientError } from "@/services/api/client";

/**
 * Creating a care receiver account.
 *
 * The Investigation Report's target users often cannot reliably self-register,
 * so the caregiver provisions the account. Unlike the old flow, the caregiver
 * types the temporary password themselves, so it is something they can actually
 * read out loud or hand over. They also choose whether the person must replace
 * it at first login (`mustChangePassword`, on by default) or is allowed to keep
 * using it.
 */

function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  autoCapitalize = "sentences",
  keyboardType = "default",
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  hint?: string;
  error?: string;
  autoCapitalize?: "none" | "sentences" | "words";
  keyboardType?: "default" | "phone-pad";
  secureTextEntry?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <View className="flex-row items-center rounded-xl border border-slate-200">
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#7A8190"
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry && !show}
          className="min-h-12 flex-1 rounded-xl px-4 text-base text-brand-text"
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={show ? "Hide password" : "Show password"}
            onPress={() => setShow((current) => !current)}
            className="px-4 py-3 active:opacity-60"
          >
            <AppIcon
              name={show ? "eye-off-outline" : "eye-outline"}
              size={20}
              color="#7A8190"
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text className="mt-1 text-sm font-semibold text-brand-error">
          {error}
        </Text>
      ) : hint ? (
        <Text className="mt-1 text-xs text-[#687572]">{hint}</Text>
      ) : null}
    </View>
  );
}

/** Suggests a username from the person's name, which most caregivers accept. */
function suggestUsername(fullName: string) {
  const cleaned = fullName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!cleaned.length) return "";
  return cleaned.slice(0, 2).join(".").slice(0, 30);
}

/** Client-side mirror of the backend password rules. */
function describePasswordError(password: string) {
  if (!password) return "Choose a temporary password to give them.";
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return "Use at least one letter and one number.";
  return "";
}

function formatTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function parseTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export default function AddSecondaryScreen() {
  const [fullName, setFullName] = useState("");
  const [relationshipLabel, setRelationshipLabel] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [checkInMinute, setCheckInMinute] = useState(480);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const effectiveUsername = username || suggestUsername(fullName);
  const passwordClientError = describePasswordError(temporaryPassword);

  const canSubmit = useMemo(
    () =>
      Boolean(
        fullName.trim().length >= 2 &&
        relationshipLabel.trim() &&
        effectiveUsername.length >= 3 &&
        !passwordClientError &&
        !isSubmitting,
      ),
    [fullName, relationshipLabel, effectiveUsername, passwordClientError, isSubmitting],
  );

  const handleSubmit = async () => {
    if (!canSubmit) return;

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const response = await createSecondaryUser({
        fullName: fullName.trim(),
        relationshipLabel: relationshipLabel.trim(),
        username: effectiveUsername,
        temporaryPassword,
        mustChangePassword,
        phone: phone.trim() || undefined,
        checkIn: { timeMinute: checkInMinute },
      });

      // The temporary password is returned exactly once, so it is handed
      // straight to the success screen and never fetched again.
      router.replace({
        pathname: "/primary/add-secondary-success",
        params: {
          name:
            response.data.connection.secondaryUser?.fullName || fullName.trim(),
          username: effectiveUsername,
          password: response.data.temporaryPassword,
        },
      } as never);
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(caught.message);
        setFieldErrors(caught.fieldErrors || {});
      } else {
        setError("The account could not be created. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <PrimaryHeader
          eyebrow="CARE NETWORK"
          title="Add someone you support"
          subtitle="You will create their account and give them the login."
          showBack
        />

        <PrimaryCard>
          <FormField
            label="Their full name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="For example: Ram Shrestha"
            autoCapitalize="words"
            error={fieldErrors.fullName}
          />

          <FormField
            label="Your relationship to them"
            value={relationshipLabel}
            onChangeText={setRelationshipLabel}
            placeholder="For example: Father, Mother, Client"
            autoCapitalize="words"
            error={fieldErrors.relationshipLabel}
          />

          <FormField
            label="Phone number (optional)"
            value={phone}
            onChangeText={setPhone}
            placeholder="+977 98XXXXXXXX"
            keyboardType="phone-pad"
            autoCapitalize="none"
            error={fieldErrors.phone}
          />
        </PrimaryCard>

        <PrimaryCard>
          <FormField
            label="Username they will sign in with"
            value={username || suggestUsername(fullName)}
            onChangeText={setUsername}
            placeholder="ram.shrestha"
            autoCapitalize="none"
            hint="Lowercase letters, numbers, dots, underscores or hyphens."
            error={fieldErrors.username}
          />

          <FormField
            label="Temporary password"
            value={temporaryPassword}
            onChangeText={setTemporaryPassword}
            placeholder="Type a password to give them"
            autoCapitalize="none"
            secureTextEntry
            hint={passwordClientError || "At least 8 characters, with a letter and a number."}
            error={fieldErrors.temporaryPassword}
          />

          {/* Whether the person must choose their own password at first login. */}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: mustChangePassword }}
            onPress={() => setMustChangePassword((current) => !current)}
            className="mb-1 flex-row items-start gap-3 rounded-xl bg-brand-aqua/40 p-4 active:opacity-80"
          >
            <AppIcon
              name={mustChangePassword ? "checkmark-circle" : "square-outline"}
              size={24}
              color={mustChangePassword ? primaryColors.navy : "#7A8190"}
            />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-brand-text">
                They must choose their own password after the first login
              </Text>
              <Text className="mt-1 text-xs leading-4 text-[#4E5668]">
                Turn this off to let them keep using the password you type here.
              </Text>
            </View>
          </Pressable>
        </PrimaryCard>

        <PrimaryCard>
          <TimeWheelField
            label="What time should they check in each day?"
            value={formatTime(checkInMinute)}
            onChange={(value) => setCheckInMinute(parseTime(value))}
          />
          <Text className="mt-3 text-xs leading-4 text-[#687572]">
            You will be alerted if they have not checked in within an hour of
            this time. You can change it later.
          </Text>
        </PrimaryCard>

        <View className="flex-row gap-2 rounded-2xl bg-brand-aqua/40 p-4">
          <AppIcon name="lock-closed" size={18} color={primaryColors.navy} />
          <Text className="flex-1 text-xs leading-5 text-[#4E5668]">
            They control what they share with you. By default you will see task
            status and check-in summaries, but not anything they choose to keep
            private.
          </Text>
        </View>

        {error ? (
          <View className="rounded-2xl border border-brand-error/30 bg-brand-error/10 p-4">
            <Text className="text-sm font-semibold text-brand-error">
              {error}
            </Text>
          </View>
        ) : null}

        <PrimaryButton
          label="Create their account"
          icon="person-add-outline"
          onPress={handleSubmit}
          disabled={!canSubmit}
          busy={isSubmitting}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
