import { Stack } from "expo-router";

import { RoleGuard } from "@/components/role-guard";

export default function SecondaryLayout() {
  return (
    <RoleGuard allow="secondary">
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen
          name="reminder-alert"
          options={{ animation: "fade", gestureEnabled: false }}
        />
      </Stack>
    </RoleGuard>
  );
}
