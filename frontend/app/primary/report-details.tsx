import { Text, View } from "react-native";
import { PrimaryCard, PrimaryHeader, PrimaryIcon, PrimaryScreen, primaryColors } from "@/components/primary/primary-ui";

const days = [
  { day: "Mon", done: 5, total: 6 }, { day: "Tue", done: 6, total: 6 }, { day: "Wed", done: 3, total: 5 },
  { day: "Thu", done: 5, total: 6 }, { day: "Fri", done: 4, total: 6 }, { day: "Sat", done: 5, total: 5 }, { day: "Sun", done: 4, total: 6 },
];

export default function PrimaryReportDetailsScreen() {
  return (
    <PrimaryScreen>
      <PrimaryHeader eyebrow="WEEKLY REPORT" title="Detailed activity" subtitle="7–13 July · Ram Shrestha" showBack />
      <PrimaryCard className="bg-brand-aqua p-5">
        <Text className="text-xs font-semibold tracking-[1.5px] text-brand-navy">COMPLETION RATE</Text>
        <Text className="mt-2 text-4xl font-semibold text-brand-text">76%</Text>
        <Text className="mt-1 font-bold text-brand-success">8% higher than last week</Text>
      </PrimaryCard>
      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Daily breakdown</Text>
      {days.map((item) => {
        const percent = Math.round((item.done / item.total) * 100);
        return (
          <PrimaryCard key={item.day}>
            <View className="flex-row items-center gap-3">
              <Text className="w-10 font-semibold text-brand-text">{item.day}</Text>
              <View className="h-3 flex-1 overflow-hidden rounded-full bg-black/10"><View className="h-full bg-brand-blue" style={{ width: `${percent}%` }} /></View>
              <Text className="w-12 text-right font-semibold text-brand-text">{item.done}/{item.total}</Text>
            </View>
          </PrimaryCard>
        );
      })}
      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Patterns noticed</Text>
      <PrimaryCard><View className="flex-row gap-3"><PrimaryIcon name="trending-up" color={primaryColors.success} className="bg-green-100" /><View className="flex-1"><Text className="font-semibold text-brand-text">Morning routine is improving</Text><Text className="mt-1 text-sm leading-5 text-[#687572]">Breakfast and medication were completed on time on five days.</Text></View></View></PrimaryCard>
      <PrimaryCard><View className="flex-row gap-3"><PrimaryIcon name="alert-circle" color={primaryColors.warning} className="bg-yellow-100" /><View className="flex-1"><Text className="font-semibold text-brand-text">Evening tasks are often late</Text><Text className="mt-1 text-sm leading-5 text-[#687572]">Consider adjusting reminder times for evening activities.</Text></View></View></PrimaryCard>
      <Text className="mt-2 text-center text-sm leading-5 text-[#687572]">Patterns are informational and are not medical advice.</Text>
    </PrimaryScreen>
  );
}
