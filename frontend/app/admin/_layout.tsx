import { Stack } from "expo-router";

import { RoleGuard } from "@/components/role-guard";

export default function AdminLayout() {
  return (
    <RoleGuard allow="admin">
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
        contentStyle: { backgroundColor: "#FFFFFF" },
        }}
      />
    </RoleGuard>
  );
}
