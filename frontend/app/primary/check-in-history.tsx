import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PrimaryCard, PrimaryHeader, PrimaryIcon, PrimaryScreen } from "@/components/primary/primary-ui";

const entries = [
  { day: "Today", mood: "Good", sleep: "Average", energy: "Normal", shared: true },
  { day: "Saturday", mood: "Very good", sleep: "Good", energy: "High", shared: true },
  { day: "Friday", mood: "Okay", sleep: "Poor", energy: "Low", shared: true },
  { day: "Thursday", mood: "Private", sleep: "Private", energy: "Private", shared: false },
];

export default function PrimaryCheckInHistoryScreen() {
  const [range, setRange] = useState("7 days");
  return (
    <PrimaryScreen>
      <PrimaryHeader eyebrow="WELL-BEING" title="Check-in history" subtitle="Review information Ram chose to share." showBack />
      <View className="mb-5 flex-row gap-2">
        {["7 days", "30 days", "3 months"].map((item) => (
          <Pressable key={item} onPress={() => setRange(item)} className={`min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 ${range === item ? "bg-brand-navy" : "bg-white"}`}>
            <Text className={`text-sm font-semibold ${range === item ? "text-white" : "text-brand-text"}`}>{item}</Text>
          </Pressable>
        ))}
      </View>
      {entries.map((entry) => (
        <PrimaryCard key={entry.day}>
          <View className="flex-row items-center gap-3">
            <PrimaryIcon name={entry.shared ? "happy-outline" : "lock-closed-outline"} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-brand-text">{entry.day}</Text>
              {entry.shared ? <Text className="mt-1 text-sm text-[#687572]">Mood: {entry.mood} · Sleep: {entry.sleep} · Energy: {entry.energy}</Text> : <Text className="mt-1 text-sm text-[#687572]">This check-in was kept private.</Text>}
            </View>
          </View>
        </PrimaryCard>
      ))}
      <PrimaryCard className="bg-brand-aqua">
        <Text className="font-semibold text-brand-text">Respecting Ram&apos;s privacy</Text>
        <Text className="mt-2 text-sm leading-5 text-[#4E5668]">Only information Ram chooses to share appears here. Private reflections remain hidden.</Text>
      </PrimaryCard>
    </PrimaryScreen>
  );
}
