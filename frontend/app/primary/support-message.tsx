import { AppIcon } from "@/components/app-icon";
import { ErrorState, LoadingState } from "@/components/data-states";
import { useApiResource } from "@/hooks/use-api-resource";
import { listConnections } from "@/services/api/care-connections";
import { ApiClientError } from "@/services/api/client";
import { sendSupportMessage } from "@/services/api/notifications";
import { useCallback, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

const PRESETS = [
  "Proud of you",
  "Great job",
  "Take care",
  "Keep going",
  "Thank you for checking in",
];

export default function SupportMessageScreen() {
  const loader = useCallback(async () => {
    const { data } = await listConnections();
    return data.connections.filter((c) => c.status === "active");
  }, []);

  const { data: connections, isLoading, error, reload } = useApiResource(loader);

  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [selected, setSelected] = useState("Proud of you");
  const [custom, setCustom] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMessage, setSentMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const message = custom.trim() || selected;

  const activeConnection =
    connections?.find((c) => c.id === selectedConnectionId) ?? connections?.[0] ?? null;

  const sendMessage = async () => {
    if (!message || !activeConnection) return;
    setSending(true);
    setErrorMessage("");
    try {
      await sendSupportMessage({
        message,
        secondaryUserId: activeConnection.secondaryUser?.id,
      });
      setSentMessage(message);
      setCustom("");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Could not send message.",
      );
    } finally {
      setSending(false);
    }
  };

  const firstName = activeConnection?.secondaryUser?.fullName?.split(" ")[0] ?? "them";
  const initials = (activeConnection?.secondaryUser?.fullName ?? "")
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="SUPPORT MESSAGE"
        title={activeConnection ? `Encourage ${firstName}` : "Send encouragement"}
        subtitle="Send a short, positive message to their notifications."
      />

      {isLoading ? (
        <LoadingState message="Loading connections…" />
      ) : error && !connections ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !connections?.length ? (
        <PrimaryCard className="bg-brand-aqua">
          <Text className="font-semibold text-brand-text">No active connections</Text>
          <Text className="mt-1 text-sm text-[#4E5668]">
            Add a care receiver to send them supportive messages.
          </Text>
        </PrimaryCard>
      ) : (
        <>
          {/* Recipient selector when there are multiple connections */}
          {connections.length > 1 ? (
            <View className="flex-row flex-wrap gap-2">
              {connections.map((conn) => {
                const isSelected =
                  conn.id === (selectedConnectionId ?? connections[0]?.id);
                const name = conn.secondaryUser?.fullName?.split(" ")[0] ?? "Person";
                return (
                  <Pressable
                    key={conn.id}
                    onPress={() => setSelectedConnectionId(conn.id)}
                    className={`min-h-12 items-center justify-center rounded-2xl border px-4 ${isSelected ? "border-brand-navy bg-brand-aqua" : "border-slate-200 bg-white"}`}
                  >
                    <Text className="font-semibold text-brand-text">{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <PrimaryCard className="bg-brand-aqua">
            <View className="flex-row items-center gap-3">
              <View className="h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-white">
                <Text className="text-xl font-semibold text-brand-navy">{initials || "?"}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-brand-text">
                  Message to {activeConnection?.secondaryUser?.fullName ?? "care receiver"}
                </Text>
                <Text className="mt-1 text-sm text-[#4E5668]">
                  Keep it simple, warm, and easy to read.
                </Text>
              </View>
              <AppIcon name="heart" size={27} color={primaryColors.navy} />
            </View>
          </PrimaryCard>

          <Text className="mb-3 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
            Choose a message
          </Text>
          <View className="mb-4 flex-row flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const isSelected = preset === selected && !custom;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setSelected(preset);
                    setCustom("");
                    setSentMessage("");
                    setErrorMessage("");
                  }}
                  className={`min-h-12 justify-center rounded-2xl border border-slate-200 px-4 ${isSelected ? "bg-brand-navy" : "bg-white"}`}
                >
                  <Text className={`font-semibold ${isSelected ? "text-white" : "text-brand-text"}`}>
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text className="mb-2 text-sm font-semibold text-brand-text">Or write your own</Text>
          <PrimaryCard>
            <TextInput
              multiline
              maxLength={120}
              value={custom}
              onChangeText={(value) => {
                setCustom(value);
                setSentMessage("");
                setErrorMessage("");
              }}
              placeholder="Write a short supportive message…"
              placeholderTextColor="#7A8190"
              textAlignVertical="top"
              className="min-h-24 text-base leading-6 text-brand-text"
            />
            <Text className="text-right text-xs text-[#687572]">{custom.length}/120</Text>
          </PrimaryCard>

          <PrimaryCard className="bg-blue-50">
            <Text className="text-xs font-semibold uppercase tracking-[1.5px] text-brand-blue">
              Preview
            </Text>
            <Text className="mt-2 text-lg font-semibold text-brand-text">
              {message || "Choose or write a message"}
            </Text>
          </PrimaryCard>

          {sentMessage ? (
            <PrimaryCard className="bg-green-50">
              <View className="flex-row items-center gap-3">
                <AppIcon name="checkmark-circle" size={27} color={primaryColors.success} />
                <Text className="flex-1 text-sm font-bold text-brand-success">
                  Sent: {sentMessage}
                </Text>
              </View>
            </PrimaryCard>
          ) : null}

          {errorMessage ? (
            <PrimaryCard className="bg-red-50">
              <Text className="text-sm font-bold text-brand-error">{errorMessage}</Text>
            </PrimaryCard>
          ) : null}

          <PrimaryButton
            label={sending ? "Sending…" : "Send support message"}
            icon="send-outline"
            onPress={sendMessage}
            busy={sending}
            disabled={sending || !message}
          />
        </>
      )}
    </PrimaryScreen>
  );
}
