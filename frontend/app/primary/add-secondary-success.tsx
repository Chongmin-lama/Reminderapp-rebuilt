import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import {
  PrimaryButton,
  PrimaryCard,
  primaryColors,
} from "@/components/primary/primary-ui";

/**
 * Handover screen for a newly created account.
 *
 * The temporary password is returned by the API exactly once and is never
 * retrievable again — it is stored only as a bcrypt hash. This screen is
 * therefore the single opportunity to pass it on, and says so plainly rather
 * than letting the caregiver assume they can look it up later.
 */
export default function AddSecondarySuccessScreen() {
  const { name, username, password } = useLocalSearchParams<{
    name?: string;
    username?: string;
    password?: string;
  }>();

  const [copied, setCopied] = useState<"username" | "password" | null>(null);

  const copy = async (value: string, which: "username" | "password") => {
    await Clipboard.setStringAsync(value);
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  };

  const firstName = name?.split(" ")[0] || "They";

  return (
    <SafeAreaView className="flex-1 bg-brand-background" edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <View className="items-center py-8">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-brand-success">
            <AppIcon name="checkmark-circle" size={44} color="#FFFFFF" />
          </View>
          <Text className="mt-5 text-center text-2xl font-bold text-brand-text">
            {name || "Their account"} is set up
          </Text>
          <Text className="mt-2 text-center text-base leading-6 text-[#4E5668]">
            Give {firstName} these details so they can sign in.
          </Text>
        </View>

        <PrimaryCard>
          <Text className="text-xs font-bold uppercase tracking-[1px] text-[#687572]">
            Username
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy username"
            onPress={() => copy(username || "", "username")}
            className="mt-1 flex-row items-center justify-between active:opacity-70"
          >
            <Text className="text-xl font-bold text-brand-text">{username}</Text>
            <AppIcon
              name={copied === "username" ? "checkmark-circle" : "save-outline"}
              size={22}
              color={copied === "username" ? "#2E7D5B" : primaryColors.navy}
            />
          </Pressable>

          <View className="my-4 h-px bg-slate-100" />

          <Text className="text-xs font-bold uppercase tracking-[1px] text-[#687572]">
            Temporary password
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy temporary password"
            onPress={() => copy(password || "", "password")}
            className="mt-1 flex-row items-center justify-between active:opacity-70"
          >
            <Text className="text-xl font-bold tracking-wider text-brand-text">{password}</Text>
            <AppIcon
              name={copied === "password" ? "checkmark-circle" : "save-outline"}
              size={22}
              color={copied === "password" ? "#2E7D5B" : primaryColors.navy}
            />
          </Pressable>
        </PrimaryCard>

        <View className="flex-row gap-2 rounded-2xl bg-brand-warning/15 p-4">
          <AppIcon name="alert-circle" size={18} color="#B07A16" />
          <Text className="flex-1 text-sm leading-5 text-[#4E5668]">
            Write this down now. The password is stored securely and cannot be shown again. If it
            is lost you can issue a new one from their profile.
          </Text>
        </View>

        <View className="flex-row gap-2 rounded-2xl bg-brand-aqua/40 p-4">
          <AppIcon name="lock-closed" size={18} color={primaryColors.navy} />
          <Text className="flex-1 text-sm leading-5 text-[#4E5668]">
            {firstName} will choose their own password the first time they sign in, so you will not
            know it afterwards.
          </Text>
        </View>

        <PrimaryButton
          label="Add a task for them"
          icon="add"
          onPress={() => router.replace("/primary/create-task" as never)}
        />
        <PrimaryButton
          label="Back to my dashboard"
          variant="secondary"
          onPress={() => router.replace("/primary" as never)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
