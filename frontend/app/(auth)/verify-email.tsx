import { AppIcon } from "@/components/app-icon";
import { verifyPrimaryEmail } from "@/services/api/auth";
import { ApiClientError } from "@/services/api/client";
import { router, useLocalSearchParams } from "expo-router";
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

export default function VerifyEmailScreen() {
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const canVerify = Boolean(email && /^\d{6}$/.test(otp) && !isSubmitting);

  const handleVerify = async () => {
    if (!canVerify) return;
    setIsSubmitting(true);
    setError("");
    try {
      await verifyPrimaryEmail({ email, otp });
      router.replace({
        pathname: "/login",
        params: { registered: "true", identifier: email },
      } as never);
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiClientError
          ? caughtError.message
          : "Verification could not be completed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-brand-background"
      edges={["top", "bottom", "left", "right"]}
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mb-8 items-center">
            <View className="h-20 w-20 items-center justify-center rounded-2xl bg-brand-navy">
              <AppIcon name="mail-outline" size={36} color="#FFFFFF" />
            </View>
            <Text className="mt-6 text-center text-3xl font-semibold text-brand-text">
              Check your email
            </Text>
            <Text className="mt-2 text-center text-base leading-6 text-[#687572]">
              Enter the six-digit code sent to {email}.
            </Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5">
            {error ? (
              <View className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <Text className="font-semibold text-brand-error">{error}</Text>
              </View>
            ) : null}
            <Text className="mb-2 text-sm font-semibold text-brand-text">
              Verification code
            </Text>
            <TextInput
              value={otp}
              onChangeText={(value) => {
                setOtp(value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              placeholder="000000"
              placeholderTextColor="#7A8190"
              keyboardType="number-pad"
              maxLength={6}
              editable={!isSubmitting}
              className="min-h-14 rounded-2xl border border-slate-200 px-4 text-center text-2xl tracking-widest text-brand-text"
            />
            <Pressable
              disabled={!canVerify}
              onPress={handleVerify}
              className={`mt-6 min-h-14 items-center justify-center rounded-2xl bg-brand-navy px-5 ${canVerify ? "" : "opacity-40"}`}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-lg font-semibold text-white">
                  Verify email
                </Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => router.replace("/register" as never)}
              className="mt-5 items-center"
            >
              <Text className="text-base font-semibold text-brand-navy">
                Use a different email
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
