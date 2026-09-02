import { AppIcon, type IconName } from "./app-icon";
import type { PropsWithChildren } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export const palette = {
  navy: "#123F4A",
  blue: "#256F68",
  aqua: "#E5F1EE",
  background: "#F6F8F7",
  text: "#182523",
  white: "#FFFFFF",
  black: "#000000",
  success: "#2F7D5B",
  warning: "#B26A1B",
  error: "#BA4642",
};

export type { IconName };

type Tone = "blue" | "red" | "green" | "yellow" | "aqua";

type CardProps = PropsWithChildren<{
  className?: string;
}>;

type PrimaryButtonProps = {
  label: string;
  icon?: IconName;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
};

export function Screen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView
      className="flex-1 bg-brand-background px-5 pt-4"
      edges={["top", "left", "right"]}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <View
      className={`mb-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
    >
      {children}
    </View>
  );
}

export function Header({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <View className="mb-4">
      <Text className="text-xs font-semibold tracking-[1.5px] text-brand-blue">
        {eyebrow}
      </Text>

      <Text className="mt-1 text-[28px] font-bold text-brand-text">
        {title}
      </Text>

      {subtitle ? (
        <Text className="mt-1 text-[14px] text-[#687572]">{subtitle}</Text>
      ) : null}
    </View>
  );
}

export function SectionTitle({
  title,
  action,
}: {
  title: string;
  action?: string;
}) {
  return (
    <View className="mb-2 mt-2 flex-row items-center justify-between">
      <Text className="text-sm font-semibold tracking-[0.4px] text-brand-text">
        {title}
      </Text>

      {action ? (
        <Text className="text-sm font-bold text-brand-blue">{action}</Text>
      ) : null}
    </View>
  );
}

export function Pill({
  label,
  tone,
}: {
  label: string;
  tone: Tone;
}) {
  const styleMap: Record<Tone, string> = {
    blue: "bg-brand-blue text-white",
    red: "bg-brand-error text-white",
    green: "bg-brand-success text-white",
    yellow: "bg-brand-warning text-brand-text",
    aqua: "bg-brand-aqua text-brand-text",
  };

  return (
    <View className={`rounded-full px-3 py-1 ${styleMap[tone]}`}>
      <Text className="text-xs font-semibold">{label}</Text>
    </View>
  );
}

export function IconBox({
  name,
  color = palette.navy,
  tone = "aqua",
}: {
  name: IconName;
  color?: string;
  tone?: Tone;
}) {
  const toneMap: Record<Tone, string> = {
    blue: "bg-brand-aqua",
    red: "bg-red-100",
    green: "bg-green-100",
    yellow: "bg-yellow-100",
    aqua: "bg-brand-aqua",
  };

  return (
    <View
      className={`h-11 w-11 items-center justify-center rounded-xl ${toneMap[tone]}`}
    >
      <AppIcon name={name} size={24} color={color} />
    </View>
  );
}

export function PrimaryButton({
  label,
  icon,
  onPress,
  disabled = false,
}: PrimaryButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`mt-2 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-navy px-4 py-4 active:opacity-80 ${
        disabled ? "opacity-50" : ""
      }`}
    >
      {icon ? (
        <AppIcon name={icon} size={20} color={palette.white} />
      ) : null}

      <Text className="text-base font-semibold text-white">{label}</Text>
    </Pressable>
  );
}
