import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { homeRouteForRole, useAuth } from "@/services/auth/auth-context";

export default function Index() {
  const { status, role } = useAuth();

  // Wait for the stored session to be verified before choosing a destination,
  // otherwise a returning user is bounced to the login screen and back.
  if (status === "restoring") {
    return (
      <View className="flex-1 items-center justify-center bg-brand-background">
        <ActivityIndicator size="large" color="#123F4A" />
      </View>
    );
  }

  if (status === "authenticated" && role) {
    return <Redirect href={homeRouteForRole(role) as never} />;
  }

  return <Redirect href="/login" />;
}
