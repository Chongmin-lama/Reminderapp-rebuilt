import { Tabs } from "expo-router";

import { AppIcon, type IconName } from "@/components/app-icon";

const icons: Record<string, IconName> = {
  index: "home",
  users: "people",
  activity: "history",
  reports: "document-text-outline",
  settings: "settings-outline",
};

export default function AdminTabsLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: "#123F4A",
        tabBarInactiveTintColor: "#84909C",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 76,
          paddingTop: 8,
          paddingBottom: 10,
          backgroundColor: "#FFFFFF",
          borderTopColor: "#E2E8F0",
          borderTopWidth: 1,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarIcon: ({ color, focused }) => (
          <AppIcon
            name={icons[route.name]}
            size={23}
            color={color}
            strokeWidth={focused ? 2.8 : 2}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
      <Tabs.Screen name="users" options={{ title: "Users" }} />
      <Tabs.Screen name="people" options={{ title: "People" }} />
      <Tabs.Screen name="activity" options={{ title: "Activity" }} />
      <Tabs.Screen name="reports" options={{ title: "Reports" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}
