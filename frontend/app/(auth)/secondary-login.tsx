import { AppIcon } from "@/components/app-icon";

import { ApiClientError } from "@/services/api/client";
import { homeRouteForRole, useAuth } from "@/services/auth/auth-context";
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

export default function SecondaryLoginScreen() {
  const { signInSecondary } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const normalizedUsername = username.trim().toLowerCase();
  const canLogin = Boolean(normalizedUsername.length >= 3 && password && !isSubmitting);

  const handleLogin = async () => {
    if (!canLogin) return;

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const user = await signInSecondary({ username: normalizedUsername, password });

      // A Secondary user given a temporary password must replace it before the
      // rest of the app opens, so the caregiver never retains their credential.
      router.replace(
        (user.access.mustChangePassword
          ? "/secondary/set-password"
          : homeRouteForRole(user.role)) as never
      );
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
            accessibilityLabel="Back to Care Taker login"
            onPress={() => router.replace("/login" as never)}
            className="h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white active:opacity-70"
          >
            <AppIcon name="arrow-back" size={24} color="#123F4A" />
          </Pressable>

          <View className="flex-1 justify-center py-8">
            <View className="mb-8 items-center">
              <View className="h-24 w-24 items-center justify-center rounded-2xl border border-slate-200 bg-brand-aqua">
                <AppIcon name="person" size={44} color="#123F4A" />
              </View>
              <Text className="mt-6 text-center text-3xl font-semibold text-brand-text">Care Receiver</Text>
              <Text className="mt-2 text-center text-base leading-6 text-[#687572]">
                Log in with the username and password your Care Taker created for you.
              </Text>
            </View>

            <View className="rounded-2xl border border-slate-200 bg-white p-5">
              {error ? (
                <View className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                  <Text className="font-semibold text-brand-error">{error}</Text>
                </View>
              ) : null}

              <Text className="mb-2 text-sm font-semibold text-brand-text">Username</Text>
              <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4">
                <AppIcon name="person-outline" size={21} color="#123F4A" />
                <TextInput
                  value={username}
                  onChangeText={(value) => {
                    setUsername(value);
                    setError("");
                    setFieldErrors((current) => ({ ...current, username: "" }));
                  }}
                  placeholder="Enter your username"
                  placeholderTextColor="#7A8190"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  editable={!isSubmitting}
                  className="ml-3 flex-1 py-4 text-base text-brand-text"
                />
              </View>
              {fieldErrors.username ? (
                <Text className="mb-4 mt-2 text-sm font-semibold text-brand-error">{fieldErrors.username}</Text>
              ) : (
                <View className="mb-4" />
              )}

              <Text className="mb-2 text-sm font-semibold text-brand-text">Password</Text>
              <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4">
                <AppIcon name="lock-closed-outline" size={21} color="#123F4A" />
                <TextInput
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setError("");
                    setFieldErrors((current) => ({ ...current, password: "" }));
                  }}
                  placeholder="Enter your password"
                  placeholderTextColor="#7A8190"
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSubmitting}
                  onSubmitEditing={handleLogin}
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
              {fieldErrors.password ? (
                <Text className="mt-2 text-sm font-semibold text-brand-error">{fieldErrors.password}</Text>
              ) : null}

              <Pressable
                disabled={!canLogin}
                onPress={handleLogin}
                className={`mt-6 min-h-14 items-center justify-center rounded-2xl bg-brand-navy px-5 active:opacity-80 ${canLogin ? "" : "opacity-40"}`}
              >
                {isSubmitting ? (
                  <View className="flex-row items-center gap-2">
                    <ActivityIndicator color="#FFFFFF" />
                    <Text className="text-lg font-semibold text-white">Logging in...</Text>
                  </View>
                ) : (
                  <Text className="text-lg font-semibold text-white">Log in</Text>
                )}
              </Pressable>
            </View>

            <Text className="mt-5 text-center text-sm leading-5 text-[#687572]">
              Need help signing in? Ask your Care Taker to check or reset your login details.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
