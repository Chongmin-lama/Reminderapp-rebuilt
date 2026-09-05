import "../global.css";

import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { Pressable, Text, View } from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { AccessibilityProvider } from "@/services/accessibility/accessibility-context";
import { AuthProvider, useAuth } from "@/services/auth/auth-context";
import { useDeviceRegistration } from "@/services/device/use-device-registration";

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore repeated calls during fast refresh.
});

export default function RootLayout() {
  useEffect(() => {
    const hide = async () => {
      await SplashScreen.hideAsync();
    };

    hide();
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        {/* Nested inside AuthProvider: accessibility settings are loaded for
            the signed-in user, so they follow the person, not the install. */}
        <AccessibilityProvider>
          <AppShell />
        </AccessibilityProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/**
 * Inside the providers so it can react to sign-in. Registration has to happen
 * before push notifications or stored accessibility settings can work.
 */
function AppShell() {
  useDeviceRegistration();
  const { sessionExpired, dismissSessionExpired } = useAuth();
  const insets = useSafeAreaInsets();

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      {sessionExpired ? (
        <View
          accessibilityRole="alert"
          className="absolute left-4 right-4 flex-row items-start rounded-2xl border border-brand-error/30 bg-white p-4 shadow-lg"
          style={{ top: insets.top + 12, elevation: 12 }}
        >
          <AppIcon name="warning-outline" size={22} color="#BA4642" />
          <View className="ml-3 flex-1">
            <Text className="text-base font-bold text-brand-text">
              Session expired
            </Text>
            <Text className="mt-0.5 text-sm leading-5 text-[#4E5668]">
              Please log in again to continue.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss session expired message"
            hitSlop={10}
            onPress={dismissSessionExpired}
            className="ml-2 h-10 w-10 items-center justify-center rounded-xl active:bg-slate-100"
          >
            <AppIcon name="close" size={22} color="#123F4A" />
          </Pressable>
        </View>
      ) : null}
      <StatusBar style="dark" />
    </>
  );
}
