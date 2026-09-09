import { AppIcon, type IconName } from "@/components/app-icon";
import {
  normalizePrimaryPhone,
  passwordByteLength,
  registerPrimary,
} from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type FieldProps = {
  label: string;
  placeholder: string;
  icon: IconName;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "email-address" | "phone-pad";
  secureTextEntry?: boolean;
  editable?: boolean;
  errorText?: string;
  onBlur?: () => void;
  onToggleSecureTextEntry?: () => void;
};

function Field({
  label,
  placeholder,
  icon,
  value,
  onChangeText,
  keyboardType = "default",
  secureTextEntry = false,
  editable = true,
  errorText,
  onBlur,
  onToggleSecureTextEntry,
}: FieldProps) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-brand-text">
        {label}
      </Text>
      <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
        <AppIcon name={icon} size={21} color="#123F4A" />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#7A8190"
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoCapitalize={
            secureTextEntry || keyboardType !== "default" ? "none" : "words"
          }
          autoCorrect={!secureTextEntry}
          autoComplete={
            secureTextEntry
              ? "new-password"
              : keyboardType === "email-address"
                ? "email"
                : keyboardType === "phone-pad"
                  ? "tel"
                  : "name"
          }
          textContentType={
            secureTextEntry
              ? "newPassword"
              : keyboardType === "email-address"
                ? "emailAddress"
                : keyboardType === "phone-pad"
                  ? "telephoneNumber"
                  : "name"
          }
          editable={editable}
          onBlur={onBlur}
          className="ml-3 flex-1 py-4 text-base text-brand-text"
        />
        {secureTextEntry && onToggleSecureTextEntry ? (
          <Pressable
            accessibilityLabel="Show password"
            hitSlop={10}
            onPress={onToggleSecureTextEntry}
          >
            <AppIcon name="eye-outline" size={22} color="#123F4A" />
          </Pressable>
        ) : (
          onToggleSecureTextEntry && (
            <Pressable
              accessibilityLabel="hide password"
              hitSlop={10}
              onPress={onToggleSecureTextEntry}
            >
              <AppIcon name="eye-off-outline" size={22} color="#123F4A" />
            </Pressable>
          )
        )}
      </View>
      {errorText ? (
        <Text className="mt-2 text-sm font-semibold text-brand-error">
          {errorText}
        </Text>
      ) : null}
    </View>
  );
}

export default function RegisterScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const passwordsMatch = password === confirmPassword;
  const normalizedPhone = normalizePrimaryPhone(phone);
  const passwordIsValid =
    password.length >= 8 &&
    passwordByteLength(password) <= 72 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password);
  const canCreate = !isSubmitting;

  const updateField = (
    setter: (value: string) => void,
    apiField: string,
    value: string,
  ) => {
    setter(value);
    setError("");
    setFieldErrors((current) => ({ ...current, [apiField]: "" }));
  };

  const handleCreateAccount = async () => {
    if (!canCreate) return;

    const nextFieldErrors: Record<string, string> = {};
    if (name.trim().length < 2)
      nextFieldErrors.fullName = "Complete your full name.";
    if (phone.trim() && !normalizedPhone) {
      nextFieldErrors.phone =
        "Enter a valid phone number or leave this field empty.";
    }
    if (!email.trim()) nextFieldErrors.email = "Complete your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextFieldErrors.email = "Enter a valid email address.";
    }
    if (!password) nextFieldErrors.password = "Complete your password.";
    else if (!passwordIsValid) {
      nextFieldErrors.password =
        passwordByteLength(password) > 72
          ? "Use no more than 72 UTF-8 bytes."
          : "Use at least 8 characters with a letter and a number.";
    }
    if (!confirmPassword)
      nextFieldErrors.confirmPassword = "Confirm your password.";
    else if (!passwordsMatch)
      nextFieldErrors.confirmPassword = "The passwords do not match.";

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError("Complete the highlighted fields.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      await registerPrimary({
        fullName: name.trim(),
        ...(normalizedPhone ? { phone: normalizedPhone } : {}),
        email: email.trim().toLowerCase(),
        password,
      });

      router.replace({
        pathname: "/verify-email",
        params: { email: email.trim().toLowerCase() },
      } as never);
    } catch (caughtError) {
      if (caughtError instanceof ApiClientError) {
        setError(caughtError.message);
        setFieldErrors(caughtError.fieldErrors || {});
      } else {
        setError("The account could not be created. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-white"
      edges={["top", "bottom", "left", "right"]}
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="mb-6 h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white"
          >
            <AppIcon name="arrow-back" size={24} color="#123F4A" />
          </Pressable>

          <Text className="text-3xl font-semibold text-brand-text">
            Create your account
          </Text>
          <Text className="mb-7 mt-2 text-base leading-6 text-[#687572]">
            Set up your Care Taker profile to start creating reminders and
            supporting someone.
          </Text>

          <View className="rounded-2xl border border-slate-200 bg-white p-5">
            {error ? (
              <View className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <Text className="font-semibold text-brand-error">{error}</Text>
              </View>
            ) : null}

            <Field
              label="Full name"
              placeholder="Enter your full name"
              icon="person-outline"
              value={name}
              onChangeText={(value) => updateField(setName, "fullName", value)}
              editable={!isSubmitting}
              errorText={fieldErrors.fullName}
            />
            <Field
              label="Phone number (optional)"
              placeholder="Add your phone for your profile"
              icon="call-outline"
              value={phone}
              onChangeText={(value) => updateField(setPhone, "phone", value)}
              keyboardType="phone-pad"
              editable={!isSubmitting}
              errorText={fieldErrors.phone}
            />
            <Field
              label="Email address"
              placeholder="Enter your email"
              icon="mail-outline"
              value={email}
              onChangeText={(value) => updateField(setEmail, "email", value)}
              keyboardType="email-address"
              editable={!isSubmitting}
              errorText={fieldErrors.email}
            />
            <Field
              label="Password"
              placeholder="At least 8 characters"
              icon="lock-closed-outline"
              value={password}
              onChangeText={(value) =>
                updateField(setPassword, "password", value)
              }
              secureTextEntry={!showPassword}
              editable={!isSubmitting}
              errorText={fieldErrors.password}
              onToggleSecureTextEntry={() =>
                setShowPassword((current) => !current)
              }
            />
            <Field
              label="Confirm password"
              placeholder="Enter the password again"
              icon="shield-checkmark-outline"
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                setError("");
                setFieldErrors((current) => ({
                  ...current,
                  confirmPassword: "",
                }));
              }}
              secureTextEntry={!showConfirmPassword}
              editable={!isSubmitting}
              errorText={fieldErrors.confirmPassword}
              onToggleSecureTextEntry={() =>
                setShowConfirmPassword((current) => !current)
              }
            />

            <Text className="mb-5 text-sm leading-5 text-[#687572]">
              By creating an account, you agree to the Terms of Service and
              Privacy Policy.
            </Text>

            <Pressable
              disabled={!canCreate}
              onPress={handleCreateAccount}
              className={`min-h-14 items-center justify-center rounded-2xl bg-brand-navy px-5 active:opacity-80 ${
                canCreate ? "" : "opacity-40"
              }`}
            >
              {isSubmitting ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator color="#FFFFFF" />
                  <Text className="text-lg font-semibold text-white">
                    Creating account...
                  </Text>
                </View>
              ) : (
                <Text className="text-lg font-semibold text-white">
                  Create account
                </Text>
              )}
            </Pressable>
          </View>

          <View className="mt-6 flex-row justify-center">
            <Text className="text-base text-[#687572]">
              Already have an account?{" "}
            </Text>
            <Pressable
              onPress={() => router.replace("/login" as never)}
              hitSlop={8}
            >
              <Text className="text-base font-semibold text-brand-navy">
                Log in
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
