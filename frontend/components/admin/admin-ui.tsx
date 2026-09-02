import { router } from "expo-router";
import type { PropsWithChildren, ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon, type IconName } from "@/components/app-icon";

export type AdminIconName = IconName;
export type AdminTone = "neutral" | "info" | "success" | "warning" | "error";

export const adminColors = {
  navy: "#123F4A",
  blue: "#256F68",
  aqua: "#E5F1EE",
  background: "#FFFFFF",
  surface: "#F6F8F7",
  text: "#182523",
  muted: "#687572",
  border: "#E2E8F0",
  white: "#FFFFFF",
  success: "#2F7D5B",
  warning: "#B26A1B",
  error: "#BA4642",
};

export function AdminScreen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView className="flex-1 bg-white px-5 pt-4" edges={["top", "left", "right"]}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function AdminHeader({
  eyebrow,
  title,
  subtitle,
  showBack = false,
  actionIcon,
  actionLabel,
  onAction,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  showBack?: boolean;
  actionIcon?: AdminIconName;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          {showBack ? (
            <Pressable
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white active:opacity-70"
            >
              <AppIcon name="arrow-back" size={23} color={adminColors.navy} />
            </Pressable>
          ) : null}
          <Text className="text-xs font-semibold tracking-[1.5px] text-brand-blue">{eyebrow}</Text>
        </View>
        {actionIcon ? (
          <Pressable
            accessibilityLabel={actionLabel}
            onPress={onAction}
            className="h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white active:opacity-70"
          >
            <AppIcon name={actionIcon} size={23} color={adminColors.navy} />
          </Pressable>
        ) : null}
      </View>
      <Text className="text-[28px] font-bold leading-9 text-brand-text">{title}</Text>
      {subtitle ? <Text className="mt-1 text-[15px] leading-6 text-[#687572]">{subtitle}</Text> : null}
    </View>
  );
}

export function AdminCard({ children, className = "" }: PropsWithChildren<{ className?: string }>) {
  return <View className={`mb-3 rounded-2xl border border-slate-200 bg-white p-4 ${className}`}>{children}</View>;
}

export function AdminIcon({
  name,
  tone = "info",
  size = 23,
}: {
  name: AdminIconName;
  tone?: AdminTone;
  size?: number;
}) {
  const wrapper = {
    neutral: "bg-slate-100",
    info: "bg-brand-aqua",
    success: "bg-green-100",
    warning: "bg-amber-100",
    error: "bg-red-100",
  }[tone];
  const color = {
    neutral: adminColors.muted,
    info: adminColors.navy,
    success: adminColors.success,
    warning: adminColors.warning,
    error: adminColors.error,
  }[tone];

  return (
    <View className={`h-11 w-11 items-center justify-center rounded-xl ${wrapper}`}>
      <AppIcon name={name} size={size} color={color} />
    </View>
  );
}

export function AdminButton({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled = false,
}: {
  label: string;
  icon?: AdminIconName;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}) {
  const background = variant === "primary" ? "bg-brand-navy" : variant === "danger" ? "bg-brand-error" : "border border-slate-300 bg-white";
  const foreground = variant === "secondary" ? adminColors.navy : adminColors.white;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl px-5 py-4 active:opacity-75 ${background} ${disabled ? "opacity-40" : ""}`}
    >
      {icon ? <AppIcon name={icon} size={21} color={foreground} /> : null}
      <Text className={`text-base font-semibold ${variant === "secondary" ? "text-brand-text" : "text-white"}`}>{label}</Text>
    </Pressable>
  );
}

export function AdminPill({ label, tone = "neutral" }: { label: string; tone?: AdminTone }) {
  const style = {
    neutral: "bg-slate-100 text-[#4E5668]",
    info: "bg-brand-aqua text-brand-navy",
    success: "bg-green-100 text-brand-success",
    warning: "bg-amber-100 text-brand-warning",
    error: "bg-red-100 text-brand-error",
  }[tone];

  return (
    <View className={`self-start rounded-full px-3 py-1.5 ${style}`}>
      <Text className="text-xs font-semibold">{label}</Text>
    </View>
  );
}

export function AdminSectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="mb-2 mt-2 flex-row items-center justify-between">
      <Text className="text-sm font-semibold uppercase tracking-[1.2px] text-brand-navy">{title}</Text>
      {action ? (
        <Pressable onPress={onAction} className="min-h-12 justify-center px-1">
          <Text className="text-sm font-semibold text-brand-blue">{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AdminFilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-12 items-center justify-center rounded-xl border px-4 ${selected ? "border-brand-navy bg-brand-navy" : "border-slate-200 bg-white"}`}
    >
      <Text className={`text-sm font-semibold ${selected ? "text-white" : "text-brand-text"}`}>{label}</Text>
    </Pressable>
  );
}

export function AdminSearchField({ value, onChangeText, placeholder = "Search" }: { value: string; onChangeText: (value: string) => void; placeholder?: string }) {
  return (
    <View className="mb-3 min-h-14 flex-row items-center rounded-2xl border border-slate-200 bg-white px-4">
      <AppIcon name="search-outline" size={21} color={adminColors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#7A8190"
        autoCorrect={false}
        className="ml-3 flex-1 py-4 text-base text-brand-text"
      />
      {value ? (
        <Pressable accessibilityLabel="Clear search" onPress={() => onChangeText("")} className="h-12 w-12 items-end justify-center">
          <AppIcon name="close-circle" size={20} color={adminColors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function AdminListRow({
  icon,
  tone = "info",
  title,
  subtitle,
  detail,
  onPress,
  right,
}: {
  icon: AdminIconName;
  tone?: AdminTone;
  title: string;
  subtitle?: string;
  detail?: string;
  onPress?: () => void;
  right?: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} className="active:opacity-75">
      <AdminCard>
        <View className="flex-row items-center gap-3">
          <AdminIcon name={icon} tone={tone} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">{title}</Text>
            {subtitle ? <Text className="mt-1 text-sm leading-5 text-[#687572]">{subtitle}</Text> : null}
            {detail ? <Text className="mt-1 text-xs font-semibold text-brand-blue">{detail}</Text> : null}
          </View>
          {right ?? (onPress ? <AppIcon name="chevron-forward" size={21} color={adminColors.navy} /> : null)}
        </View>
      </AdminCard>
    </Pressable>
  );
}

export function toneForStatus(status: string): AdminTone {
  if (["Active", "Delivered", "Resolved", "Success"].includes(status)) return "success";
  if (["Suspended", "Failed", "High", "Error"].includes(status)) return "error";
  if (["Inactive", "Pending", "Reviewing", "Medium", "Warning"].includes(status)) return "warning";
  if (["Care Taker", "Care Receiver", "Open", "Info"].includes(status)) return "info";
  return "neutral";
}
