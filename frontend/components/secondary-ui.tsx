import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import { Pressable, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";
import { Card, IconBox, palette, type IconName } from "@/components/app-ui";

export type SecondaryTaskStatus = "Now" | "Upcoming" | "Completed" | "Missed";

export type SecondaryTask = {
  id: string;
  time: string;
  title: string;
  description: string;
  category: string;
  icon: IconName;
  status: SecondaryTaskStatus;
  priority?: "High" | "Normal";
  proofRequired?: boolean;
};

export function SecondaryPageHeader({
  eyebrow,
  title,
  subtitle,
  showBack = false,
  actionIcon,
  onAction,
  actionBadge = 0,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  showBack?: boolean;
  actionIcon?: IconName;
  onAction?: () => void;
  /** Unread count shown as a red dot on the action button. */
  actionBadge?: number;
}) {
  const { theme } = useAccessibility();
  const type = useScaledType();

  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          {showBack ? (
            <Pressable
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white active:opacity-70"
            >
              <AppIcon name="arrow-back" size={24} color={palette.navy} />
            </Pressable>
          ) : null}
          <Text
            className="font-semibold tracking-[1.5px]"
            style={{ ...type(12), color: theme.colours.accent }}
          >
            {eyebrow}
          </Text>
        </View>
        {actionIcon ? (
          <Pressable
            onPress={onAction}
            className="h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm active:opacity-70"
          >
            <AppIcon name={actionIcon} size={24} color={palette.navy} />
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
      <Text
        accessibilityRole="header"
        className="font-bold"
        style={{ ...type(28, 1.25), color: theme.colours.text }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          className="mt-1"
          style={{ ...type(15), color: theme.colours.mutedText }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function LargeActionButton({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled = false,
}: {
  label: string;
  icon?: IconName;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}) {
  const { theme } = useAccessibility();
  const type = useScaledType();

  const background =
    variant === "primary"
      ? theme.colours.accent
      : variant === "danger"
        ? theme.colours.danger
        : theme.colours.surface;
  const foreground =
    variant === "secondary" ? theme.colours.text : theme.colours.onAccent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      // The touch target grows with the "large buttons" setting rather than
      // being a fixed class, so the setting has a measurable effect.
      style={{
        minHeight: theme.minTouchTarget,
        backgroundColor: background,
        borderColor:
          variant === "secondary" ? theme.colours.border : background,
        borderWidth: variant === "secondary" ? 2 : 0,
        opacity: disabled ? 0.4 : 1,
      }}
      className="flex-row items-center justify-center gap-2 rounded-2xl px-5 py-4 active:opacity-75"
    >
      {icon ? (
        <AppIcon
          name={icon}
          size={Math.round(22 * theme.scale)}
          color={foreground}
        />
      ) : null}
      <Text
        className="font-semibold"
        style={{ ...type(16), color: foreground }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ChoiceChip({
  label,
  selected,
  onPress,
  icon,
  iconName,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: string;
  iconName?: IconName;
}) {
  const { theme } = useAccessibility();
  const type = useScaledType();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: theme.minTouchTarget,
        backgroundColor: selected
          ? theme.colours.accent
          : theme.colours.surface,
        borderColor: selected ? theme.colours.accent : theme.colours.border,
        // A thicker border in high contrast: the selected state must be
        // distinguishable without relying on colour alone.
        borderWidth: theme.colours.border === "#000000" ? 2 : 1,
      }}
      className="flex-1 items-center justify-center rounded-xl px-3 active:opacity-75"
    >
      {iconName ? (
        <AppIcon
          name={iconName}
          size={Math.round(24 * theme.scale)}
          color={selected ? theme.colours.onAccent : theme.colours.accent}
        />
      ) : icon ? (
        <Text
          className="mb-1"
          style={{ fontSize: Math.round(24 * theme.scale) }}
        >
          {icon}
        </Text>
      ) : null}
      <Text
        className="text-center font-semibold"
        style={{
          ...type(14),
          color: selected ? theme.colours.onAccent : theme.colours.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TaskCard({ task }: { task: SecondaryTask }) {
  const statusTone = {
    Now: "bg-brand-error text-white",
    Upcoming: "bg-brand-warning text-brand-text",
    Completed: "bg-brand-success text-white",
    Missed: "bg-[#A7ACB8] text-brand-text",
  }[task.status];

  return (
    <Pressable
      onPress={() => router.push(`/secondary/task/${task.id}` as never)}
    >
      <Card>
        <View className="flex-row items-center gap-3">
          <IconBox
            name={task.icon}
            tone={
              task.status === "Completed"
                ? "green"
                : task.status === "Now"
                  ? "red"
                  : "aqua"
            }
            color={task.status === "Now" ? palette.error : palette.navy}
          />
          <View className="flex-1">
            <Text className="text-xs font-semibold text-brand-blue">
              {task.time} · {task.category}
            </Text>
            <Text className="mt-1 text-base font-semibold text-brand-text">
              {task.title}
            </Text>
          </View>
          <View className={`rounded-full px-3 py-1.5 ${statusTone}`}>
            <Text className="text-xs font-semibold">{task.status}</Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

export function SettingRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
}: PropsWithChildren<{
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
}>) {
  return (
    <Pressable onPress={onPress} className="mb-3 active:opacity-75">
      <View className="min-h-[76px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <IconBox name={icon} />
        <View className="flex-1">
          <Text className="text-base font-semibold text-brand-text">
            {title}
          </Text>
          {subtitle ? (
            <Text className="mt-1 text-[13px] text-[#687572]">{subtitle}</Text>
          ) : null}
        </View>
        {right ?? (
          <AppIcon name="chevron-forward" size={22} color={palette.navy} />
        )}
      </View>
    </Pressable>
  );
}
