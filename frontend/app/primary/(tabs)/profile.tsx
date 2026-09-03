import { AppIcon } from "@/components/app-icon";
import { useAuth } from "@/services/auth/auth-context";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
  type PrimaryIconName,
} from "@/components/primary/primary-ui";

type ProfileRoute =
  | "/primary/personal-information"
  | "/primary/notification-settings"
  | "/primary/security"
  | "/primary/care-connections"
  | "/primary/help";

const settings: {
  icon: PrimaryIconName;
  title: string;
  subtitle: string;
  route: ProfileRoute;
}[] = [
  {
    icon: "person-circle-outline",
    title: "Personal information",
    subtitle: "Name, phone, email and timezone",
    route: "/primary/personal-information",
  },
  {
    icon: "notifications-outline",
    title: "Notifications",
    subtitle: "Missed-task and check-in alerts",
    route: "/primary/notification-settings",
  },
  {
    icon: "lock-closed-outline",
    title: "Privacy and security",
    subtitle: "Password, privacy and connected devices",
    route: "/primary/security",
  },
  {
    icon: "people-outline",
    title: "Care connections",
    subtitle: "Manage people connected to your account",
    route: "/primary/care-connections",
  },
  {
    icon: "help-circle-outline",
    title: "Help and support",
    subtitle: "Guides, contact and app information",
    route: "/primary/help",
  },
];

export default function PrimaryProfileScreen() {
  const { user, signOut } = useAuth();
  const fullName = user?.profile.fullName || "Your profile";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((namePart) => namePart[0])
    .join("")
    .toUpperCase();
  const roleLabel =
    user?.role === "primary" ? "Care Taker" : user?.role || "Account";
  const statusLabel = (user?.status || "active")
    .replace(/_/g, " ")
    .toUpperCase();

  // Clearing the session is what actually logs the user out. Navigating to the
  // login screen while the token is still stored would let the route guard see
  // a valid session and send them straight back in.
  const handleLogout = async () => {
    await signOut();
    router.replace("/login" as never);
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        eyebrow="MY ACCOUNT"
        title="Profile"
        subtitle="Manage your Care Taker account, privacy and preferences."
      />

      <PrimaryCard className="items-center bg-brand-aqua py-6">
        <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-slate-200 bg-white">
          <Text className="text-4xl font-semibold text-brand-navy">
            {initials}
          </Text>
        </View>
        <Text className="mt-3 text-2xl font-semibold text-brand-text">
          {fullName}
        </Text>
        <Text className="mt-1 font-semibold text-[#4E5668]">{roleLabel}</Text>
        <View className="mt-3 rounded-full bg-brand-success px-4 py-1.5">
          <Text className="text-xs font-semibold text-white">
            ACCOUNT {statusLabel}
          </Text>
        </View>
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Account settings
      </Text>
      {settings.map((item) => (
        <Pressable
          key={item.title}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.subtitle}`}
          onPress={() => router.push(item.route as never)}
          className="active:opacity-75"
        >
          <PrimaryCard>
            <View className="flex-row items-center gap-3">
              <PrimaryIcon name={item.icon} />
              <View className="flex-1">
                <Text className="text-base font-semibold text-brand-text">
                  {item.title}
                </Text>
                <Text className="mt-1 text-sm leading-5 text-[#687572]">
                  {item.subtitle}
                </Text>
              </View>
              <AppIcon
                name="chevron-forward"
                size={22}
                color={primaryColors.navy}
              />
            </View>
          </PrimaryCard>
        </Pressable>
      ))}

      <View className="mb-3 mt-1 flex-row items-center justify-center gap-2">
        <AppIcon
          name="shield-checkmark-outline"
          size={17}
          color={primaryColors.muted}
        />
        <Text className="text-sm text-[#687572]">
          Your account is protected on this device.
        </Text>
      </View>

      <PrimaryButton
        label="Log out"
        icon="log-out-outline"
        variant="secondary"
        onPress={handleLogout}
      />
    </PrimaryScreen>
  );
}
