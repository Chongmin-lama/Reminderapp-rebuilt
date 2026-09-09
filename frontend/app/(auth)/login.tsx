import { AppIcon } from "@/components/app-icon";
import { Image } from "expo-image";
import { ApiClientError } from "@/services/api/client";
import { homeRouteForRole, useAuth } from "@/services/auth/auth-context";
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

export default function LoginScreen() {
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{
    registered?: string;
    identifier?: string;
  }>();
  const [identifier, setIdentifier] = useState(params.identifier || "");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const canLogin = Boolean(identifier.trim() && password && !isSubmitting);

  const handleLogin = async () => {
    if (!identifier.trim() || !password || isSubmitting) return;

    setIsSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const user = await signIn({
        identifier: identifier.trim(),
        password,
        rememberMe,
      });
      router.replace(
        (user.access.mustChangePassword
          ? "/secondary/set-password"
          : homeRouteForRole(user.role)) as never,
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
          showsVerticalScrollIndicator={false}
        >
          <View className="mb-8 items-center">
            <View className="h-20 w-20 items-center justify-center rounded-2xl shadow-sm">
              <Image
                source={require("../../assets/images/logo.jpg")}
                style={{ width: 70, height: 70, borderRadius: 12 }}
                contentFit="contain"
                accessibilityLabel="Careminder logo"
              />
            </View>
            <Text className="mt-6 text-center text-3xl font-semibold text-brand-text">
              Log in to Careminder
            </Text>
            <Text className="mt-2 text-center text-base leading-6 text-[#687572]">
              Use your email, phone number, or username.
            </Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            {params.registered === "true" ? (
              <View className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
                <Text className="font-semibold text-brand-success">
                  Account created. Log in to continue.
                </Text>
              </View>
            ) : null}

            {error ? (
              <View className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <Text className="font-semibold text-brand-error">{error}</Text>
              </View>
            ) : null}

            <Text className="mb-2 text-sm font-semibold text-brand-text">
              Email, phone number, or username
            </Text>
            <View className="mb-4 min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
              <AppIcon name="person-outline" size={21} color="#123F4A" />
              <TextInput
                value={identifier}
                onChangeText={(value) => {
                  setIdentifier(value);
                  setError("");
                  setFieldErrors((current) => ({ ...current, identifier: "" }));
                }}
                placeholder="you@example.com, +977..., or username"
                placeholderTextColor="#7A8190"
                keyboardType="email-address"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isSubmitting}
                className="ml-3 flex-1 py-4 text-base text-brand-text"
              />
            </View>
            {fieldErrors.identifier ? (
              <Text className="-mt-2 mb-4 text-sm font-semibold text-brand-error">
                {fieldErrors.identifier}
              </Text>
            ) : null}

            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-brand-text">
                Password
              </Text>
            </View>
            <View className="min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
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
                textContentType="password"
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isSubmitting}
                onSubmitEditing={handleLogin}
                className="ml-3 flex-1 py-4 text-base text-brand-text"
              />
              <Pressable
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
                hitSlop={10}
                onPress={() => setShowPassword((current) => !current)}
              >
                <AppIcon
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color="#123F4A"
                />
              </Pressable>
            </View>
            {fieldErrors.password ? (
              <Text className="mt-2 text-sm font-semibold text-brand-error">
                {fieldErrors.password}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
              onPress={() => setRememberMe((current) => !current)}
              className="mt-5 flex-row items-center"
            >
              <View
                className={`h-6 w-6 items-center justify-center rounded-md border ${rememberMe ? "border-brand-navy bg-brand-navy" : "border-slate-300 bg-white"}`}
              >
                {rememberMe ? (
                  <AppIcon name="checkmark" size={16} color="#FFFFFF" />
                ) : null}
              </View>
              <Text className="ml-3 text-base text-brand-text">
                Remember me
              </Text>
            </Pressable>

            <Pressable
              disabled={!canLogin}
              onPress={handleLogin}
              className={`mt-6 min-h-14 items-center justify-center rounded-2xl bg-brand-navy px-5 active:opacity-80 ${
                canLogin ? "" : "opacity-40"
              }`}
            >
              {isSubmitting ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator color="#FFFFFF" />
                  <Text className="text-lg font-semibold text-white">
                    Logging in...
                  </Text>
                </View>
              ) : (
                <Text className="text-lg font-semibold text-white">Log in</Text>
              )}
            </Pressable>
          </View>

          <View className="mt-6 flex-row items-center justify-center">
            <Text className="text-base text-[#687572]">
              Don&apos;t have an account?{" "}
            </Text>
            <Pressable
              onPress={() => router.push("/register" as never)}
              hitSlop={8}
            >
              <Text className="text-base font-semibold text-brand-navy">
                Create account
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
