import { AppIcon } from "@/components/app-icon";
import { ApiClientError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-context";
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

export default function AdminLoginScreen() {
  const { signInAdmin } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const canLogin = Boolean(email.trim() && password && !isSubmitting);

  const handleLogin = async () => {
    if (!canLogin) return;

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      await signInAdmin({ email: email.trim(), password });
      router.replace("/admin" as never);
    } catch (caughtError) {
      if (caughtError instanceof ApiClientError) {
        setError(caughtError.message);
        setFieldErrors(caughtError.fieldErrors || {});
      } else {
        setError("Login could not be completed. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "bottom", "left", "right"]}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            accessibilityLabel="Back to main login"
            onPress={() => router.replace("/login" as never)}
            className="h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white active:opacity-70"
          >
            <AppIcon name="arrow-back" size={24} color="#123F4A" />
          </Pressable>

          <View className="flex-1 justify-center py-8">
            <View className="mb-8 items-center">
              <View className="h-24 w-24 items-center justify-center rounded-2xl border border-slate-200 bg-brand-aqua">
                <AppIcon name="shield-checkmark" size={44} color="#123F4A" />
              </View>
              <Text className="mt-6 text-center text-3xl font-semibold text-brand-text">Admin login</Text>
              <Text className="mt-2 text-center text-base leading-6 text-[#687572]">
                Sign in to manage users and monitor system activity.
              </Text>
            </View>

            <View className="rounded-2xl border border-slate-200 bg-white p-5">
              <Text className="mb-2 text-sm font-semibold text-brand-text">Email address</Text>
              <View className="mb-4 min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4">
                <AppIcon name="mail-outline" size={21} color="#123F4A" />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Enter your admin email"
                  placeholderTextColor="#7A8190"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  className="ml-3 flex-1 py-4 text-base text-brand-text"
                />
              </View>
              {fieldErrors.email ? (
                <Text className="mb-2 text-sm font-semibold text-brand-error">
                  {fieldErrors.email}
                </Text>
              ) : null}

              <Text className="mb-2 text-sm font-semibold text-brand-text">Password</Text>
              <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4">
                <AppIcon name="lock-closed-outline" size={21} color="#123F4A" />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor="#7A8190"
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                  className="ml-3 flex-1 py-4 text-base text-brand-text"
                />
                <Pressable
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                  hitSlop={10}
                  onPress={() => setShowPassword((current) => !current)}
                >
                  <AppIcon name={showPassword ? "eye-off-outline" : "eye-outline"} size={22} color="#123F4A" />
                </Pressable>
              </View>

              {error ? (
                <View className="mt-4 rounded-2xl border border-brand-error/30 bg-brand-error/10 p-3">
                  <Text className="text-sm font-semibold text-brand-error">{error}</Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !canLogin, busy: isSubmitting }}
                disabled={!canLogin}
                onPress={handleLogin}
                className={`mt-6 min-h-14 flex-row items-center justify-center rounded-2xl bg-brand-navy px-5 active:opacity-80 ${canLogin ? "" : "opacity-40"}`}
              >
                {isSubmitting ? <ActivityIndicator color="white" /> : null}
                <Text className={`text-lg font-semibold text-white ${isSubmitting ? "ml-2" : ""}`}>
                  {isSubmitting ? "Signing in…" : "Log in"}
                </Text>
              </Pressable>
            </View>

            <Text className="mt-5 text-center text-sm leading-5 text-[#687572]">
              Admin accounts are issued by the system owner.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
