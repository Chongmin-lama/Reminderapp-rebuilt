import { Stack } from "expo-router";

import { RoleGuard } from "@/components/role-guard";

export default function PrimaryLayout() {
  return (
    <RoleGuard allow="primary">
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
        }}
      />
    </RoleGuard>
  );
}
