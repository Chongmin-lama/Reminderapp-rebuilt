import { Tabs } from "expo-router";

import { AppIcon, type IconName } from "@/components/app-icon";
const icons: Record<string, IconName> = {
  index: "home",
  tasks: "checkbox",
  people: "people",
  reports: "bar-chart",
  profile: "person",
};
export default function Layout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: "#153B5B",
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
            size={24}
            color={color}
            strokeWidth={focused ? 2.8 : 2}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="tasks" options={{ title: "Tasks" }} />
      <Tabs.Screen name="people" options={{ title: "People" }} />
      <Tabs.Screen name="reports" options={{ title: "Reports" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
