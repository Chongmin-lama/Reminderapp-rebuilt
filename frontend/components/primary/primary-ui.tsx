import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon, type IconName } from "@/components/app-icon";

export type PrimaryIconName = IconName;
export type CareTaskStatus = "Pending" | "Completed" | "Missed";

export type CareTask = {
  id: string;
  time: string;
  title: string;
  category: string;
  icon: PrimaryIconName;
  status: CareTaskStatus;
  priority: "Normal" | "High";
};

export const primaryColors = {
  navy: "#123F4A",
  blue: "#256F68",
  aqua: "#E5F1EE",
  text: "#182523",
  muted: "#687572",
  success: "#2F7D5B",
  warning: "#B26A1B",
  error: "#BA4642",
  white: "#FFFFFF",
};

export function PrimaryScreen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView className="flex-1 bg-brand-background px-5 pt-4" edges={["top", "left", "right"]}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function PrimaryHeader({ eyebrow, title, subtitle, actionIcon, onAction, actionBadge = 0, showBack = false }: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actionIcon?: PrimaryIconName;
  onAction?: () => void;
  /** Unread count shown as a red dot on the action button. */
  actionBadge?: number;
  showBack?: boolean;
}) {
  return (
    <View className="mb-5">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          {showBack ? (
            <Pressable
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white active:opacity-70"
            >
              <AppIcon name="arrow-back" size={24} color={primaryColors.navy} />
            </Pressable>
          ) : null}
          <Text className="text-xs font-semibold tracking-[1.5px] text-brand-blue">{eyebrow}</Text>
        </View>
        {actionIcon ? (
          <Pressable onPress={onAction} className="h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm">
            <AppIcon name={actionIcon} size={23} color={primaryColors.navy} />
            {actionBadge > 0 ? (
              <View
                className="absolute -right-1.5 -top-1.5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-brand-error px-1"
                style={{ minHeight: 20 }}
              >
                <Text className="text-[11px] font-bold leading-4 text-white">
                  {actionBadge > 99 ? "99+" : String(actionBadge)}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>
      <Text className="mt-1 text-[28px] font-bold leading-9 text-brand-text">{title}</Text>
      {subtitle ? <Text className="mt-1 text-[15px] leading-6 text-[#687572]">{subtitle}</Text> : null}
    </View>
  );
}

export function PrimaryCard({ children, className = "" }: PropsWithChildren<{ className?: string }>) {
  return <View className={`mb-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</View>;
}

export function PrimaryIcon({ name, color = primaryColors.navy, className = "bg-brand-aqua" }: {
  name: PrimaryIconName;
  color?: string;
  className?: string;
}) {
  return (
    <View className={`h-11 w-11 items-center justify-center rounded-xl ${className}`}>
      <AppIcon name={name} size={24} color={color} />
    </View>
  );
}

export function PrimaryButton({ label, icon, onPress, variant = "primary", disabled = false, busy = false }: {
  label: string;
  icon?: PrimaryIconName;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  /** Blocks the action and dims the control, e.g. an incomplete form. */
  disabled?: boolean;
  /** Shows a spinner for an in-flight request; implies disabled. */
  busy?: boolean;
}) {
  const background = variant === "primary" ? "bg-brand-navy" : variant === "danger" ? "bg-brand-error" : "border border-slate-300 bg-white";
  const text = variant === "secondary" ? "text-brand-text" : "text-white";
  const iconColor = variant === "secondary" ? primaryColors.navy : primaryColors.white;
  const isBlocked = disabled || busy;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isBlocked, busy }}
      disabled={isBlocked}
      onPress={onPress}
      className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl px-5 py-4 active:opacity-75 ${background} ${isBlocked ? "opacity-40" : ""}`}
    >
      {busy ? <ActivityIndicator color={iconColor} /> : icon ? <AppIcon name={icon} size={22} color={iconColor} /> : null}
      <Text className={`text-base font-semibold ${text}`}>{label}</Text>
    </Pressable>
  );
}

export function StatusPill({ status }: { status: CareTaskStatus }) {
  const style = status === "Completed" ? "bg-brand-success text-white" : status === "Missed" ? "bg-brand-error text-white" : "bg-brand-warning text-brand-text";
  return (
    <View className={`rounded-full px-3 py-1.5 ${style}`}>
      <Text className="text-xs font-semibold">{status}</Text>
    </View>
  );
}
