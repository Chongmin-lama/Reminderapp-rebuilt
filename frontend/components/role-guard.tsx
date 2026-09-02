import { Redirect, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { homeRouteForRole, useAuth } from "@/services/auth/auth-context";
import type { UserRole } from "@/types/api";

/**
 * Blocks a role-specific stack for anyone who is not signed in with that role.
 *
 * Typing /admin into the URL, or navigating there in code, previously reached
 * the full admin interface. The stack now renders nothing until the session is
 * confirmed, and redirects a mismatched role to its own home.
 *
 * This is defence in depth, not the security boundary: every endpoint is
 * independently protected on the server.
 */
export function RoleGuard({
  allow,
  children,
}: {
  allow: UserRole;
  children: ReactNode;
}) {
  const { status, role, mustChangePassword } = useAuth();
  const pathname = usePathname();

  if (status === "restoring") {
    return (
      <View className="flex-1 items-center justify-center bg-brand-background">
        <ActivityIndicator size="large" color="#123F4A" />
        <Text className="mt-4 text-base text-[#687572]">Checking your session…</Text>
      </View>
    );
  }

  if (status === "signed-out" || !role) {
    return <Redirect href="/login" />;
  }

  if (role !== allow) {
    return <Redirect href={homeRouteForRole(role) as never} />;
  }

  // A temporary password must be replaced before the rest of the app opens.
  // The cast matches the convention used across the app; expo-router
  // regenerates its typed-route manifest on the next `expo start`.
  // This page lives inside the Secondary layout too. Do not redirect it to
  // itself, otherwise Expo Router continuously replaces the current route.
  if (
    mustChangePassword &&
    role === "secondary" &&
    pathname !== "/secondary/set-password"
  ) {
    return <Redirect href={"/secondary/set-password" as never} />;
  }

  return <>{children}</>;
}
