import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import {
  useAccessibility,
  useScaledType,
} from "@/services/accessibility/accessibility-context";

/**
 * Shared loading, error and empty states.
 *
 * `size` exists because the Secondary user's interface needs noticeably larger
 * text and touch targets than the caregiver's: the report's usability finding
 * is that one density does not serve both audiences.
 */

type Size = "regular" | "large";

export function LoadingState({
  message = "Loading…",
  size = "regular",
}: {
  message?: string;
  size?: Size;
}) {
  const large = size === "large";
  const { theme } = useAccessibility();
  const type = useScaledType();

  return (
    <View className="items-center justify-center py-16">
      <ActivityIndicator size="large" color={theme.colours.accent} />
      <Text
        className="mt-4 text-center"
        accessibilityRole="text"
        style={{ ...type(large ? 18 : 14), color: theme.colours.mutedText }}
      >
        {message}
      </Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  size = "regular",
}: {
  message: string;
  onRetry: () => void;
  size?: Size;
}) {
  const large = size === "large";
  const { theme } = useAccessibility();
  const type = useScaledType();

  return (
    <View className="items-center justify-center px-4 py-12">
      <View
        className={`items-center justify-center rounded-full bg-brand-error/10 ${
          large ? "h-20 w-20" : "h-16 w-16"
        }`}
      >
        <AppIcon name="alert-circle" size={large ? 40 : 32} color="#B4423A" />
      </View>

      <Text
        className="mt-4 text-center font-semibold"
        style={{ ...type(large ? 20 : 16), color: theme.colours.text }}
      >
        {message}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Try again"
        onPress={onRetry}
        className="mt-6 items-center justify-center rounded-2xl px-8 active:opacity-80"
        style={{
          minHeight: large ? theme.minTouchTarget : 48,
          backgroundColor: theme.colours.accent,
        }}
      >
        <Text className="font-bold" style={{ ...type(large ? 18 : 16), color: theme.colours.onAccent }}>
          Try again
        </Text>
      </Pressable>
    </View>
  );
}

export function EmptyState({
  icon = "checkmark-circle",
  title,
  message,
  action,
  size = "regular",
}: {
  icon?: Parameters<typeof AppIcon>[0]["name"];
  title: string;
  message?: string;
  action?: ReactNode;
  size?: Size;
}) {
  const large = size === "large";
  const { theme } = useAccessibility();
  const type = useScaledType();

  return (
    <View
      className="items-center justify-center rounded-2xl px-6 py-12"
      style={{
        backgroundColor: theme.colours.surface,
        borderColor: theme.colours.border,
        borderWidth: 1,
      }}
    >
      <View
        className={`items-center justify-center rounded-full bg-brand-aqua ${
          large ? "h-20 w-20" : "h-16 w-16"
        }`}
      >
        <AppIcon name={icon} size={large ? 40 : 32} color="#123F4A" />
      </View>

      <Text
        className="mt-4 text-center font-semibold"
        style={{ ...type(large ? 20 : 18), color: theme.colours.text }}
      >
        {title}
      </Text>

      {message ? (
        <Text
          className="mt-2 text-center"
          style={{ ...type(large ? 16 : 14), color: theme.colours.mutedText }}
        >
          {message}
        </Text>
      ) : null}

      {action ? <View className="mt-6 w-full">{action}</View> : null}
    </View>
  );
}
