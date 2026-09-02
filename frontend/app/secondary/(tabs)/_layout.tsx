import { Tabs } from "expo-router";

import { AppIcon } from "@/components/app-icon";
import { palette, type IconName } from "@/components/app-ui";

const icons: Record<string, IconName> = {
  index: "home",
  tasks: "checkbox",
  "check-in": "happy",
  history: "calendar",
  profile: "person",
};

export default function SecondaryTabsLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: palette.navy,
        tabBarInactiveTintColor: "#84909C",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 76,
          paddingTop: 8,
          paddingBottom: 10,
          backgroundColor: palette.white,
          borderTopColor: "#E2E8F0",
          borderTopWidth: 1,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarIcon: ({ color, focused }) => (
          <AppIcon
            name={icons[route.name]}
            size={25}
            color={color}
            strokeWidth={focused ? 2.8 : 2}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="tasks" options={{ title: "Tasks" }} />
      <Tabs.Screen name="check-in" options={{ title: "Check-in" }} />
      <Tabs.Screen name="history" options={{ title: "History" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
