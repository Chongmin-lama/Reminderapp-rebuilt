import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PrimaryButton, PrimaryCard, PrimaryHeader, PrimaryIcon, PrimaryScreen } from "@/components/primary/primary-ui";

export default function PrimaryExportReportScreen() {
  const [format, setFormat] = useState("PDF");
  const [range, setRange] = useState("This week");
  const [exported, setExported] = useState(false);

  if (exported) {
    return (
      <PrimaryScreen>
        <View className="flex-1 items-center justify-center py-20">
          <PrimaryIcon name="checkmark-circle" color="#2E9D61" className="h-24 w-24 rounded-2xl bg-green-100" />
          <Text className="mt-6 text-center text-3xl font-semibold text-brand-text">Report ready</Text>
          <Text className="mb-8 mt-3 text-center text-base leading-6 text-[#687572]">Your {format} report for {range.toLowerCase()} has been prepared.</Text>
          <View className="w-full gap-3"><PrimaryButton label="Done" onPress={() => router.back()} /><PrimaryButton label="Export another" variant="secondary" onPress={() => setExported(false)} /></View>
        </View>
      </PrimaryScreen>
    );
  }

  return (
    <PrimaryScreen>
      <PrimaryHeader eyebrow="REPORTS" title="Export report" subtitle="Choose what you want to include." showBack />
      <Text className="mb-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">File format</Text>
      <View className="mb-5 flex-row gap-3">
        {["PDF", "CSV"].map((item) => <Pressable key={item} onPress={() => setFormat(item)} className={`min-h-16 flex-1 items-center justify-center rounded-2xl border border-slate-200 ${format === item ? "bg-brand-navy" : "bg-white"}`}><Text className={`text-lg font-semibold ${format === item ? "text-white" : "text-brand-text"}`}>{item}</Text></Pressable>)}
      </View>
      <Text className="mb-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Date range</Text>
      {[
        "This week", "Last 30 days", "Last 3 months",
      ].map((item) => <Pressable key={item} onPress={() => setRange(item)}><PrimaryCard className={range === item ? "border-brand-blue" : ""}><View className="flex-row items-center gap-3"><View className={`h-6 w-6 items-center justify-center rounded-full border-2 ${range === item ? "border-brand-blue" : "border-black"}`}>{range === item ? <View className="h-3 w-3 rounded-full bg-brand-blue" /> : null}</View><Text className="flex-1 text-base font-semibold text-brand-text">{item}</Text></View></PrimaryCard></Pressable>)}
      <PrimaryCard className="bg-brand-aqua"><Text className="font-semibold text-brand-text">Included information</Text><Text className="mt-2 text-sm leading-6 text-[#4E5668]">Task completion, missed tasks, shared check-in summaries, and routine patterns. Private reflections are excluded.</Text></PrimaryCard>
      <PrimaryButton label={`Prepare ${format} report`} icon="download-outline" onPress={() => setExported(true)} />
    </PrimaryScreen>
  );
}
