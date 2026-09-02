import { AppIcon } from "@/components/app-icon";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import {
  PrimaryButton,
  PrimaryCard,
  PrimaryHeader,
  PrimaryIcon,
  PrimaryScreen,
  primaryColors,
} from "@/components/primary/primary-ui";

const times = ["7:00 AM", "8:00 AM", "9:00 AM", "7:00 PM"];
const reminderLeads = ["At check-in time", "10 min before", "30 min before"];
const days = ["M", "T", "W", "T2", "F", "S", "S2"];
const dayLabels: Record<string, string> = { M: "Monday", T: "Tuesday", W: "Wednesday", T2: "Thursday", F: "Friday", S: "Saturday", S2: "Sunday" };

export default function CheckInScheduleScreen() {
  const [time, setTime] = useState("8:00 AM");
  const [lead, setLead] = useState("10 min before");
  const [selectedDays, setSelectedDays] = useState(days);
  const [missedAlert, setMissedAlert] = useState(true);
  const [message, setMessage] = useState("");

  const toggleDay = (day: string) => {
    setSelectedDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day]);
    setMessage("");
  };

  const save = () => {
    if (selectedDays.length === 0) {
      setMessage("Choose at least one check-in day.");
      return;
    }
    setMessage(`Schedule saved: ${time} on ${selectedDays.length} day${selectedDays.length === 1 ? "" : "s"} each week.`);
  };

  return (
    <PrimaryScreen>
      <PrimaryHeader
        showBack
        eyebrow="DAILY CHECK-IN"
        title="Check-in schedule"
        subtitle="Choose when Ram is reminded to complete his short daily check-in."
      />

      <PrimaryCard className="bg-brand-aqua">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="happy-outline" className="bg-white" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Current schedule</Text>
            <Text className="mt-1 text-xl font-semibold text-brand-navy">Every day at {time}</Text>
          </View>
        </View>
      </PrimaryCard>

      <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Check-in time</Text>
      <View className="mb-4 flex-row flex-wrap gap-2">
        {times.map((option) => {
          const selected = option === time;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => { setTime(option); setMessage(""); }}
              className={`min-h-12 justify-center rounded-2xl border border-slate-200 px-4 ${selected ? "bg-brand-navy" : "bg-white"}`}
            >
              <Text className={`font-semibold ${selected ? "text-white" : "text-brand-text"}`}>{option}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Repeat on</Text>
      <View className="mb-4 flex-row justify-between gap-1">
        {days.map((day) => {
          const selected = selectedDays.includes(day);
          return (
            <Pressable
              key={day}
              accessibilityRole="checkbox"
              accessibilityLabel={dayLabels[day]}
              accessibilityState={{ checked: selected }}
              onPress={() => toggleDay(day)}
              className={`h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 ${selected ? "bg-brand-blue" : "bg-white"}`}
            >
              <Text className={`text-xs font-semibold ${selected ? "text-white" : "text-brand-text"}`}>{day.replace("2", "")}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-2 text-sm font-semibold uppercase tracking-[1.5px] text-brand-navy">Reminder</Text>
      {reminderLeads.map((option) => {
        const selected = option === lead;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => { setLead(option); setMessage(""); }}
            className={`mb-2 min-h-14 flex-row items-center rounded-2xl border border-slate-200 px-4 ${selected ? "bg-brand-aqua" : "bg-white"}`}
          >
            <AppIcon name={selected ? "radio-button-on" : "radio-button-off"} size={23} color={primaryColors.navy} />
            <Text className="ml-3 flex-1 font-semibold text-brand-text">{option}</Text>
          </Pressable>
        );
      })}

      <PrimaryCard className="mt-2">
        <View className="flex-row items-center gap-3">
          <PrimaryIcon name="alert-circle-outline" />
          <View className="flex-1">
            <Text className="text-base font-semibold text-brand-text">Missed check-in alert</Text>
            <Text className="mt-1 text-sm leading-5 text-[#687572]">Alert Maya 60 minutes after a missed check-in.</Text>
          </View>
          <Switch
            value={missedAlert}
            onValueChange={(value) => { setMissedAlert(value); setMessage(""); }}
            trackColor={{ false: "#A7ACB8", true: primaryColors.aqua }}
            thumbColor={missedAlert ? primaryColors.navy : primaryColors.white}
          />
        </View>
      </PrimaryCard>

      {message ? (
        <PrimaryCard className={selectedDays.length ? "bg-green-50" : "bg-red-50"}>
          <Text className={`text-sm font-bold ${selectedDays.length ? "text-brand-success" : "text-brand-error"}`}>{message}</Text>
        </PrimaryCard>
      ) : null}

      <PrimaryButton label="Save check-in schedule" icon="calendar-outline" onPress={save} />
    </PrimaryScreen>
  );
}
