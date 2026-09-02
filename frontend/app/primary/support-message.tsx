import { AppIcon } from "@/components/app-icon";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

const presets = ["Proud of you", "Great job", "Take care", "Keep going", "Thank you for checking in"];

export default function SupportMessageScreen() {
  const [selected, setSelected] = useState("Proud of you");
  const [custom, setCustom] = useState("");
  const [sentMessage, setSentMessage] = useState("");

  const message = custom.trim() || selected;

  const sendMessage = () => {
    if (!message) return;
    setSentMessage(message);
    setCustom("");
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="SUPPORT MESSAGE"
        title="Encourage Ram"
        subtitle="Send a short, positive message to his notifications."
      />

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <View className="h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-white">
            <Text className="text-xl font-semibold text-brand-navy">RS</Text>
          </View>
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Message to Ram Shrestha</Text>
            <Text className="mt-1 text-sm text-[#4E5668]">Keep it simple, warm, and easy to read.</Text>
          </View>
          <AppIcon name="heart" size={27} color={primaryColors.navy} />
        </View>
      </PrimaryCard>

      <Text className="mb-3 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">
        Choose a message
      </Text>
      <View className="mb-4 flex-row flex-wrap gap-2">
        {presets.map((preset) => {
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
              }}
              className={`min-h-12 justify-center rounded-2xl border border-slate-200 px-4 ${isSelected ? "bg-brand-navy" : "bg-white"}`}
            >
              <Text className={`font-semibold ${isSelected ? "text-white" : "text-brand-text"}`}>{preset}</Text>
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
          }}
          placeholder="Write a short supportive message..."
          placeholderTextColor="#7A8190"
          textAlignVertical="top"
          className="min-h-24 text-base leading-6 text-brand-text"
        />
        <Text className="text-right text-xs text-[#687572]">{custom.length}/120</Text>
      </PrimaryCard>

      <PrimaryCard className="bg-blue-50">
        <Text className="text-xs font-semibold uppercase tracking-[1.5px] text-brand-blue">Preview</Text>
        <Text className="mt-2 text-lg font-semibold text-brand-text">{message || "Choose or write a message"}</Text>
        <Text className="mt-1 text-sm text-[#687572]">From Maya</Text>
      </PrimaryCard>

      {sentMessage ? (
        <PrimaryCard className="bg-green-50">
          <View className="flex-row items-center gap-3">
            <AppIcon name="checkmark-circle" size={27} color={primaryColors.success} />
            <Text className="flex-1 text-sm font-bold text-brand-success">Message sent: {sentMessage}</Text>
          </View>
        </PrimaryCard>
      ) : null}

      <PrimaryButton label="Send support message" icon="send-outline" onPress={sendMessage} />
    </PrimaryScreen>
  );
}
